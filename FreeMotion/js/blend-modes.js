window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const INV255 = 1 / 255;
  FM.BLEND_MANUAL = Object.assign(Object.create(null), {
    'linear-burn': function (bd, sd, W, H) {
      const n = Math.min(W * H * 4, bd.length, sd.length);
      for (let i = 0; i < n; i += 4) {
        const sa = sd[i + 3];
        if (sa === 0) continue;
        const ba = bd[i + 3];
        if (ba === 0) { bd[i] = sd[i]; bd[i + 1] = sd[i + 1]; bd[i + 2] = sd[i + 2]; bd[i + 3] = sa; continue; }
        const as = sa * INV255, ab = ba * INV255;
        const k2 = as * ab, k1 = as - k2, k3 = ab - k2, ao = as + k3, f = 255 / ao;
        let cb = bd[i] * INV255, cs = sd[i] * INV255, b = Math.max(0, cb + cs - 1);
        bd[i] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 1] * INV255; cs = sd[i + 1] * INV255; b = Math.max(0, cb + cs - 1);
        bd[i + 1] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 2] * INV255; cs = sd[i + 2] * INV255; b = Math.max(0, cb + cs - 1);
        bd[i + 2] = (k1 * cs + k2 * b + k3 * cb) * f;
        bd[i + 3] = ao * 255;
      }
    },
    'darker-color': function (bd, sd, W, H) {
      const n = Math.min(W * H * 4, bd.length, sd.length);
      for (let i = 0; i < n; i += 4) {
        const sa = sd[i + 3];
        if (sa === 0) continue;
        const ba = bd[i + 3];
        if (ba === 0) { bd[i] = sd[i]; bd[i + 1] = sd[i + 1]; bd[i + 2] = sd[i + 2]; bd[i + 3] = sa; continue; }
        const as = sa * INV255, ab = ba * INV255;
        const k2 = as * ab, k1 = as - k2, k3 = ab - k2, ao = as + k3;
        const keepBackdrop = (bd[i] + bd[i + 1] + bd[i + 2]) <= (sd[i] + sd[i + 1] + sd[i + 2]);
        const kS = keepBackdrop ? k1 : k1 + k2, kB = keepBackdrop ? k2 + k3 : k3, f = 1 / ao;
        bd[i] = (kS * sd[i] + kB * bd[i]) * f;
        bd[i + 1] = (kS * sd[i + 1] + kB * bd[i + 1]) * f;
        bd[i + 2] = (kS * sd[i + 2] + kB * bd[i + 2]) * f;
        bd[i + 3] = ao * 255;
      }
    },
    'lighter-color': function (bd, sd, W, H) {
      const n = Math.min(W * H * 4, bd.length, sd.length);
      for (let i = 0; i < n; i += 4) {
        const sa = sd[i + 3];
        if (sa === 0) continue;
        const ba = bd[i + 3];
        if (ba === 0) { bd[i] = sd[i]; bd[i + 1] = sd[i + 1]; bd[i + 2] = sd[i + 2]; bd[i + 3] = sa; continue; }
        const as = sa * INV255, ab = ba * INV255;
        const k2 = as * ab, k1 = as - k2, k3 = ab - k2, ao = as + k3;
        const ls = sd[i] + sd[i + 1] + sd[i + 2];
        const lb = bd[i] + bd[i + 1] + bd[i + 2];
        const keepSource = ls >= lb;
        const kS = keepSource ? k1 + k2 : k1, kB = keepSource ? k3 : k2 + k3, f = 1 / ao;
        bd[i] = (kS * sd[i] + kB * bd[i]) * f;
        bd[i + 1] = (kS * sd[i + 1] + kB * bd[i + 1]) * f;
        bd[i + 2] = (kS * sd[i + 2] + kB * bd[i + 2]) * f;
        bd[i + 3] = ao * 255;
      }
    },
    'soft-overlay': function (bd, sd, W, H) {
      const n = Math.min(W * H * 4, bd.length, sd.length);
      for (let i = 0; i < n; i += 4) {
        const sa = sd[i + 3];
        if (sa === 0) continue;
        const ba = bd[i + 3];
        if (ba === 0) { bd[i] = sd[i]; bd[i + 1] = sd[i + 1]; bd[i + 2] = sd[i + 2]; bd[i + 3] = sa; continue; }
        const as = sa * INV255, ab = ba * INV255;
        const k2 = as * ab, k1 = as - k2, k3 = ab - k2, ao = as + k3, f = 255 / ao;
        let cb = bd[i] * INV255, cs = sd[i] * INV255;
        let b = cb <= 0.5 ? cs - (1 - 2 * cb) * cs * (1 - cs)
                          : cs + (2 * cb - 1) * ((cs <= 0.25 ? ((16 * cs - 12) * cs + 4) * cs : Math.sqrt(cs)) - cs);
        bd[i] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 1] * INV255; cs = sd[i + 1] * INV255;
        b = cb <= 0.5 ? cs - (1 - 2 * cb) * cs * (1 - cs)
                      : cs + (2 * cb - 1) * ((cs <= 0.25 ? ((16 * cs - 12) * cs + 4) * cs : Math.sqrt(cs)) - cs);
        bd[i + 1] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 2] * INV255; cs = sd[i + 2] * INV255;
        b = cb <= 0.5 ? cs - (1 - 2 * cb) * cs * (1 - cs)
                      : cs + (2 * cb - 1) * ((cs <= 0.25 ? ((16 * cs - 12) * cs + 4) * cs : Math.sqrt(cs)) - cs);
        bd[i + 2] = (k1 * cs + k2 * b + k3 * cb) * f;
        bd[i + 3] = ao * 255;
      }
    },
    'vivid-light': function (bd, sd, W, H) {
      const n = Math.min(W * H * 4, bd.length, sd.length);
      for (let i = 0; i < n; i += 4) {
        const sa = sd[i + 3];
        if (sa === 0) continue;
        const ba = bd[i + 3];
        if (ba === 0) { bd[i] = sd[i]; bd[i + 1] = sd[i + 1]; bd[i + 2] = sd[i + 2]; bd[i + 3] = sa; continue; }
        const as = sa * INV255, ab = ba * INV255;
        const k2 = as * ab, k1 = as - k2, k3 = ab - k2, ao = as + k3, f = 255 / ao;
        let cb = bd[i] * INV255, cs = sd[i] * INV255;
        let b = cs <= 0.5 ? (cb >= 1 ? 1 : (cs <= 0 ? 0 : 1 - Math.min(1, (1 - cb) / (2 * cs))))
                          : (cb <= 0 ? 0 : (cs >= 1 ? 1 : Math.min(1, cb / (2 * (1 - cs)))));
        bd[i] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 1] * INV255; cs = sd[i + 1] * INV255;
        b = cs <= 0.5 ? (cb >= 1 ? 1 : (cs <= 0 ? 0 : 1 - Math.min(1, (1 - cb) / (2 * cs))))
                      : (cb <= 0 ? 0 : (cs >= 1 ? 1 : Math.min(1, cb / (2 * (1 - cs)))));
        bd[i + 1] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 2] * INV255; cs = sd[i + 2] * INV255;
        b = cs <= 0.5 ? (cb >= 1 ? 1 : (cs <= 0 ? 0 : 1 - Math.min(1, (1 - cb) / (2 * cs))))
                      : (cb <= 0 ? 0 : (cs >= 1 ? 1 : Math.min(1, cb / (2 * (1 - cs)))));
        bd[i + 2] = (k1 * cs + k2 * b + k3 * cb) * f;
        bd[i + 3] = ao * 255;
      }
    },
    'linear-dodge': function (bd, sd, W, H) {
      const n = Math.min(W * H * 4, bd.length, sd.length);
      for (let i = 0; i < n; i += 4) {
        const sa = sd[i + 3];
        if (sa === 0) continue;
        const ba = bd[i + 3];
        if (ba === 0) { bd[i] = sd[i]; bd[i + 1] = sd[i + 1]; bd[i + 2] = sd[i + 2]; bd[i + 3] = sa; continue; }
        const as = sa * INV255, ab = ba * INV255;
        const k2 = as * ab, k1 = as - k2, k3 = ab - k2, ao = as + k3, f = 255 / ao;
        let cb = bd[i] * INV255, cs = sd[i] * INV255, b = cb + cs; if (b > 1) b = 1;
        bd[i] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 1] * INV255; cs = sd[i + 1] * INV255; b = cb + cs; if (b > 1) b = 1;
        bd[i + 1] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 2] * INV255; cs = sd[i + 2] * INV255; b = cb + cs; if (b > 1) b = 1;
        bd[i + 2] = (k1 * cs + k2 * b + k3 * cb) * f;
        bd[i + 3] = ao * 255;
      }
    },

    'linear-light': function (bd, sd, W, H) {
      const n = Math.min(W * H * 4, bd.length, sd.length);
      for (let i = 0; i < n; i += 4) {
        const sa = sd[i + 3];
        if (sa === 0) continue;
        const ba = bd[i + 3];
        if (ba === 0) { bd[i] = sd[i]; bd[i + 1] = sd[i + 1]; bd[i + 2] = sd[i + 2]; bd[i + 3] = sa; continue; }
        const as = sa * INV255, ab = ba * INV255;
        const k2 = as * ab, k1 = as - k2, k3 = ab - k2, ao = as + k3, f = 255 / ao;
        let cb = bd[i] * INV255, cs = sd[i] * INV255, b = Math.min(1, Math.max(0, cb + 2 * cs - 1));
        bd[i] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 1] * INV255; cs = sd[i + 1] * INV255; b = Math.min(1, Math.max(0, cb + 2 * cs - 1));
        bd[i + 1] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 2] * INV255; cs = sd[i + 2] * INV255; b = Math.min(1, Math.max(0, cb + 2 * cs - 1));
        bd[i + 2] = (k1 * cs + k2 * b + k3 * cb) * f;
        bd[i + 3] = ao * 255;
      }
    },
    'pin-light': function (bd, sd, W, H) {
      const n = Math.min(W * H * 4, bd.length, sd.length);
      for (let i = 0; i < n; i += 4) {
        const sa = sd[i + 3];
        if (sa === 0) continue;
        const ba = bd[i + 3];
        if (ba === 0) { bd[i] = sd[i]; bd[i + 1] = sd[i + 1]; bd[i + 2] = sd[i + 2]; bd[i + 3] = sa; continue; }
        const as = sa * INV255, ab = ba * INV255;
        const k2 = as * ab, k1 = as - k2, k3 = ab - k2, ao = as + k3, f = 255 / ao;
        let cb = bd[i] * INV255, cs = sd[i] * INV255;
        let b = cs <= 0.5 ? Math.min(cb, 2 * cs) : Math.max(cb, 2 * cs - 1);
        bd[i] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 1] * INV255; cs = sd[i + 1] * INV255;
        b = cs <= 0.5 ? Math.min(cb, 2 * cs) : Math.max(cb, 2 * cs - 1);
        bd[i + 1] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 2] * INV255; cs = sd[i + 2] * INV255;
        b = cs <= 0.5 ? Math.min(cb, 2 * cs) : Math.max(cb, 2 * cs - 1);
        bd[i + 2] = (k1 * cs + k2 * b + k3 * cb) * f;
        bd[i + 3] = ao * 255;
      }
    },
    'subtract': function (bd, sd, W, H) {
      const n = Math.min(W * H * 4, bd.length, sd.length);
      for (let i = 0; i < n; i += 4) {
        const sa = sd[i + 3];
        if (sa === 0) continue;
        const ba = bd[i + 3];
        if (ba === 0) { bd[i] = sd[i]; bd[i + 1] = sd[i + 1]; bd[i + 2] = sd[i + 2]; bd[i + 3] = sa; continue; }
        const as = sa * INV255, ab = ba * INV255;
        const k2 = as * ab, k1 = as - k2, k3 = ab - k2, ao = as + k3, f = 255 / ao;
        let cb = bd[i] * INV255, cs = sd[i] * INV255, b = Math.max(0, cb - cs);
        bd[i] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 1] * INV255; cs = sd[i + 1] * INV255; b = Math.max(0, cb - cs);
        bd[i + 1] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 2] * INV255; cs = sd[i + 2] * INV255; b = Math.max(0, cb - cs);
        bd[i + 2] = (k1 * cs + k2 * b + k3 * cb) * f;
        bd[i + 3] = ao * 255;
      }
    },
    'divide': function (bd, sd, W, H) {
      const n = Math.min(W * H * 4, bd.length, sd.length);
      for (let i = 0; i < n; i += 4) {
        const sa = sd[i + 3];
        if (sa === 0) continue;
        const ba = bd[i + 3];
        if (ba === 0) { bd[i] = sd[i]; bd[i + 1] = sd[i + 1]; bd[i + 2] = sd[i + 2]; bd[i + 3] = sa; continue; }
        const as = sa * INV255, ab = ba * INV255;
        const k2 = as * ab, k1 = as - k2, k3 = ab - k2, ao = as + k3, f = 255 / ao;
        let cb = bd[i] * INV255, cs = sd[i] * INV255;
        let b = cb === 0 ? 0 : (cs === 0 ? 1 : Math.min(1, cb / cs));
        bd[i] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 1] * INV255; cs = sd[i + 1] * INV255;
        b = cb === 0 ? 0 : (cs === 0 ? 1 : Math.min(1, cb / cs));
        bd[i + 1] = (k1 * cs + k2 * b + k3 * cb) * f;
        cb = bd[i + 2] * INV255; cs = sd[i + 2] * INV255;
        b = cb === 0 ? 0 : (cs === 0 ? 1 : Math.min(1, cb / cs));
        bd[i + 2] = (k1 * cs + k2 * b + k3 * cb) * f;
        bd[i + 3] = ao * 255;
      }
    },

  });

})(window.FM);
