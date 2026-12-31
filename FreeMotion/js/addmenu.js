window.FM = window.FM || {};
(function (FM) {
  'use strict';

  function ico(inner) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>';
  }
  function icoMulti(inner) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>';
  }
  function importIcon(gid) {
    return icoMulti('<defs><linearGradient id="' + gid + '" x1="12" y1="3" x2="12" y2="21" gradientUnits="userSpaceOnUse">'
      + '<stop offset="0" stop-color="#ffffff" stop-opacity="1"/><stop offset="1" stop-color="#ffffff" stop-opacity=".55"/></linearGradient></defs>'
      + '<path d="M12 16V4M7 9l5-5 5 5" stroke="url(#' + gid + ')"/>'
      + '<path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" stroke="url(#' + gid + ')"/>');
  }
  var ACCEPT_ALL = 'video/*,image/*,audio/*';
  var ACCEPT_AUDIO = 'audio/*,video/*,.mp3,.m4a,.aac,.wav,.flac,.ogg,.oga,.opus,.aif,.aiff,.caf,.wma,.amr,.mp4,.mov,.m4v';
  function pickFiles(accept, wantAudio) {
    var fi = document.getElementById('file-input');
    if (!fi) return;
    FM._wantAudioOnly = !!wantAudio;
    fi.setAttribute('accept', accept || ACCEPT_ALL);
    fi.click();
    setTimeout(function () { fi.setAttribute('accept', ACCEPT_ALL); }, 0);
  }
  FM._audioAccept = function () { return ACCEPT_AUDIO; };
  function fileImport() { pickFiles(ACCEPT_ALL, false); }
  function audioImport() {
    pickFiles(ACCEPT_AUDIO, true);
  }
  fileImport.picks = audioImport.picks = true;
  function shp(kind, opts) { var f = function () { FM.addShapeLayer && FM.addShapeLayer(kind, opts); }; f.shape = kind; f.shapeOpts = opts || null; return f; }

  function newDrawings() { return !!(FM.newShapes && FM.newShapes() && (!FM.fullEditor || FM.fullEditor())); }
  function traced(kind, opts, old) {
    if (!FM.traceShapePath || (FM.fullEditor && !FM.fullEditor())) return ico(old);
    var asp = (opts && opts.aspect) || (FM.SHAPE_ASPECT && FM.SHAPE_ASPECT[kind]) || [1, 1], k = 18 / Math.max(asp[0], asp[1]), w = asp[0] * k, h = asp[1] * k, d = '';
    var P = function (x, y) { return x.toFixed(2) + ' ' + y.toFixed(2) + ' '; }, L = FM.freshShape(Object.assign({ type: 'shape', shape: kind }, opts && opts.extra));
    var pen = {
      beginPath: function () { d = ''; }, moveTo: function (x, y) { d += 'M' + P(x, y); }, lineTo: function (x, y) { d += 'L' + P(x, y); }, closePath: function () { d += 'Z'; },
      bezierCurveTo: function (a, b, c, e, x, y) { d += 'C' + P(a, b) + P(c, e) + P(x, y); }, quadraticCurveTo: function (a, b, x, y) { d += 'Q' + P(a, b) + P(x, y); },
      rect: function (x, y, rw, rh) { d += 'M' + P(x, y) + 'h' + rw.toFixed(2) + 'v' + rh.toFixed(2) + 'h' + (-rw).toFixed(2) + 'Z'; },
      ellipse: function (cx, cy, rx, ry, turn, from, to, back) {
        var span = to - from; if (Math.abs(span) < 6.28) { span %= 2 * Math.PI; if (back && span > 0) span -= 2 * Math.PI; if (!back && span < 0) span += 2 * Math.PI; } else if (back) span = -Math.abs(span);
        var at = function (a) { return P(cx + rx * Math.cos(a), cy + ry * Math.sin(a)); }, n = Math.ceil(Math.abs(span) / Math.PI - 1e-6), i;
        d += (d && !/Z$/.test(d) ? 'L' : 'M') + at(from); for (i = 1; i <= n; i++) d += 'A' + P(rx, ry) + '0 0 ' + (span > 0 ? 1 : 0) + ' ' + at(from + span * i / n);
      }
    };
    FM.traceShapePath(pen, L, (24 - w) / 2, (24 - h) / 2, w, h, 0);
    return ico('<path d="' + d.trim() + '"/>');
  }
  function basic(label, old, kind, opts) { return { label: label, get icon() { return traced(kind, opts, old); }, add: shp(kind, opts) }; }
  function polyD(kind) {
    var a0 = (FM.SHAPE_ASPECT && FM.SHAPE_ASPECT[kind]) || [1, 1], own = newDrawings() ? FM.shapeOutline({ type: 'shape', shape: kind, shp: {} }, a0[0], a0[1], 0) : null;
    var polys = own || (FM.SHAPE_POLYS && FM.SHAPE_POLYS[kind]) || [];
    var open = kind === 'spiral';
    var asp = (FM.SHAPE_ASPECT && FM.SHAPE_ASPECT[kind]) || [1, 1];
    var k = 18 / Math.max(asp[0], asp[1]);
    var bw = asp[0] * k, bh = asp[1] * k;
    var ox = (24 - bw) / 2, oy = (24 - bh) / 2;
    var M = function (p) { return [(ox + p[0] * bw), (oy + p[1] * bh)]; };
    var f = function (q) { return q[0].toFixed(2) + ' ' + q[1].toFixed(2); };
    var sub = function (pl) {
      var n = pl.length; if (!n) return '';
      var closed = !open;
      var out = 'M' + f(M(pl[0]));
      var segs = closed ? n : n - 1;
      for (var i = 0; i < segs; i++) {
        var p1 = pl[i], p2 = closed ? pl[(i + 1) % n] : pl[i + 1];
        if (p1[2] !== 1 && p2[2] !== 1) { out += ' L' + f(M(p2)); continue; }
        if (!FM.pointCtrl) { out += ' L' + f(M(p2)); continue; }
        var c1 = FM.pointCtrl(pl, i, closed).out, c2 = FM.pointCtrl(pl, i + 1, closed).in;
        out += ' C' + f(M(c1)) + ' ' + f(M(c2)) + ' ' + f(M(p2));
      }
      return out + (closed ? ' Z' : '');
    };
    return polys.map(sub).join(' ');
  }
  function icoPoly(kind, outline) {
    var d = polyD(kind), open = kind === 'spiral';
    var body = (open || outline)
      ? '<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="' + (outline ? 1.8 : 1.4) + '" stroke-linejoin="round"/>'
      : '<path d="' + d + '" fill="currentColor" stroke="none"/>';
    return '<svg viewBox="0 0 24 24">' + body + '</svg>';
  }
  var LIB_SHAPES = [
    ['speech', 'Speech'], ['moon', 'Moon'], ['snowflake', 'Snowflake'], ['shield', 'Shield'], ['check', 'Check'],
    ['droplet', 'Droplet'], ['cloud', 'Cloud'], ['play', 'Play'], ['spiral', 'Spiral'], ['sparkle', 'Sparkle'],
    ['stamp', 'Stamp'], ['bolt', 'Bolt'], ['puzzle', 'Puzzle'], ['pushpin', 'Pushpin'],
    ['flag', 'Flag'], ['thumbsup', 'Thumbs up'], ['paperplane', 'Paper plane'], ['house', 'House'], ['laurel', 'Laurel'],
    ['bookmark', 'Bookmark'], ['pointhand', 'Pointing hand'], ['flame', 'Flame'], ['banner', 'Banner'], ['ribbon', 'Silk ribbon'], ['wreath', 'Wreath'],
    ['plane', 'Plane'], ['umbrella', 'Umbrella'], ['bomb', 'Bomb'],
    ['boat', 'Boat'], ['magnifier', 'Magnifier'], ['key', 'Key'], ['sun', 'Sun'], ['person', 'Person'],
    ['rocket', 'Rocket'], ['envelope', 'Envelope'], ['woman', 'Woman'], ['car', 'Car'], ['carfront', 'Car (front)'],
    ['cross', 'Cross'], ['pin', 'Map pin'], ['lock', 'Lock'],
    ['gear', 'Gear'], ['crown', 'Crown'], ['eye', 'Eye'], ['note', 'Music note'],
    ['starburst', 'Starburst'], ['clock', 'Clock'],
  ];
  function libEntries(wantAudio) {
    var lib = FM.mediaLib;
    if (!lib) return [];
    return lib.list().filter(function (m) { return !!lib.isAudio(m) === !!wantAudio; }).map(function (m) {
      return {
        label: m.name, mid: m.mid, kind: wantAudio ? 'audio' : m.kind, dur: m.dur,
        icon: ico(wantAudio ? '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'
          : m.kind === 'video' ? '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5l5 2.5-5 2.5z"/>'
          : '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="11" r="2"/><path d="M4 18l5-5 4 3 3-2 4 4"/>'),
        add: function () { FM.mediaLib.use(m.mid); },
      };
    });
  }
  var INSTANT = [
    { label: 'Text', icon: ico('<path d="M6 5h12M12 5v14M9 19h6"/>'), add: function () { FM.addTextLayer && FM.addTextLayer(); } },
    { label: 'Captions', icon: ico('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 11h3M7 14.5h6M14 11h3"/>'), add: function () { FM.addCaptionLayer && FM.addCaptionLayer(); } },
    { label: 'Sketching', icon: ico('<g transform="translate(2.4,-2.6) scale(0.9)" fill="currentColor" stroke="none"><path d="M4.2 19.8l.9-3.4L15.6 5.9a1.7 1.7 0 0 1 2.4 0l1.1 1.1a1.7 1.7 0 0 1 0 2.4L8.6 19.9l-3.4.9z"/></g><path d="M6.2 18.7c1.7-2.7 3.4 2.7 5.1 0"/>'), add: function () { FM.startDraw && FM.startDraw('freehand'); } },
    { label: 'Custom shape', icon: ico('<path d="M5 16.6c0-5.6 8-3.2 8-8.8" stroke-linecap="butt"/><rect x="2.4" y="16.6" width="5.2" height="5.2" rx=".9"/><rect x="10.4" y="2.6" width="5.2" height="5.2" rx=".9"/><path d="M15.6 5.2h3.4" stroke-linecap="butt"/><circle cx="20.5" cy="5.2" r="1.5" fill="currentColor" stroke="none"/>'), add: function () { FM.startDraw && FM.startDraw('vector'); } },
  ];
  var TABS = [
    { key: 'object', label: 'Elements', icon: icoMulti(
      '<defs><linearGradient id="fm-ic-el" x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">'
      + '<stop offset="0" stop-color="#C9B8FF"/><stop offset="1" stop-color="#7C5CE0"/></linearGradient></defs>'
      + '<path d="M12 2.6l8.2 4.7v9.4L12 21.4l-8.2-4.7V7.3z" stroke="url(#fm-ic-el)"/>'
      + '<path d="M3.8 7.3L12 12l8.2-4.7M12 12v9.4" stroke="url(#fm-ic-el)"/>'), options: function () {
      var base = INSTANT.concat([
        { label: 'Camera', icon: ico('<rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 10l5-3v10l-5-3z"/>'), add: function () { FM.addCameraLayer && FM.addCameraLayer(); } },
        { label: 'Controller', icon: ico('<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M12 9.5v5M9.5 12h5"/>'),
          desc: 'An invisible handle. Parent layers to it, then move it to move them all together.',
          add: function () { FM.addNullLayer && FM.addNullLayer(); } },
        { label: 'Adjustment', icon: ico('<circle cx="12" cy="12" r="8"/><path d="M4 12h16"/>'),
          desc: 'Applies its effects to everything BELOW it, so one grade can cover the whole video.',
          add: function () { FM.addAdjustmentLayer && FM.addAdjustmentLayer(); } },
        { label: 'New group', icon: ico('<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2.5h7A1.5 1.5 0 0 1 19 10v7.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 3 17.5z"/><path d="M11 12.5h4M13 10.5v4"/>'), add: function () { FM.addEmptyGroup && FM.addEmptyGroup(); } },
      ]);
      var saved = (FM.elements ? FM.elements.list() : []) || [];
      base.push({
        label: 'Custom elements',
        icon: icoMulti(
          '<defs>'
          + '<linearGradient id="fm-ic-ce1" x1="3" y1="3" x2="10" y2="10" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#7FD4FF"/><stop offset="1" stop-color="#4F9BFF"/></linearGradient>'
          + '<linearGradient id="fm-ic-ce2" x1="14" y1="3" x2="21" y2="10" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFC86B"/><stop offset="1" stop-color="#FF8A3D"/></linearGradient>'
          + '<linearGradient id="fm-ic-ce3" x1="3" y1="14" x2="10" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#9BE88A"/><stop offset="1" stop-color="#49C97E"/></linearGradient>'
          + '<linearGradient id="fm-ic-ce4" x1="14" y1="14" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#F5A8E4"/><stop offset="1" stop-color="#C86BFF"/></linearGradient>'
          + '</defs>'
          + '<rect x="3" y="3" width="7" height="7" rx="1.5" stroke="url(#fm-ic-ce1)"/>'
          + '<rect x="14" y="3" width="7" height="7" rx="1.5" stroke="url(#fm-ic-ce2)"/>'
          + '<rect x="3" y="14" width="7" height="7" rx="1.5" stroke="url(#fm-ic-ce3)"/>'
          + '<path d="M17.5 14v7M14 17.5h7" stroke="url(#fm-ic-ce4)"/>'),
        add: function () {
          if (FM.elementsBrowser) FM.elementsBrowser.open();
          else if (FM.toast) FM.toast('Elements browser unavailable');
        },
      });
      return base;
    } },
    { key: 'shape', label: 'Shape', icon: icoMulti(
      '<defs>'
      + '<linearGradient id="fm-ic-sq" x1="4" y1="4" x2="13" y2="13" gradientUnits="userSpaceOnUse">'
      + '<stop offset="0" stop-color="#A5CDFF"/><stop offset="1" stop-color="#3B82F6"/></linearGradient>'
      + '<linearGradient id="fm-ic-ci" x1="11" y1="11" x2="21" y2="21" gradientUnits="userSpaceOnUse">'
      + '<stop offset="0" stop-color="#7FF0DE"/><stop offset="1" stop-color="#12A594"/></linearGradient>'
      + '</defs>'
      + '<rect x="4" y="4" width="9" height="9" rx="1.5" stroke="url(#fm-ic-sq)"/>'
      + '<circle cx="16" cy="16" r="5" stroke="url(#fm-ic-ci)"/>'), options: [
      basic('Square', '<rect x="5" y="5" width="14" height="14" rx="1.5"/>', 'rect', { name: 'Square', aspect: [1, 1] }),
      { label: 'Squircle', icon: icoPoly('squircle', true), add: shp('squircle', { name: 'Squircle', aspect: [1, 1] }) },
      basic('Rectangle', '<rect x="4" y="6" width="16" height="12" rx="1.5"/>', 'rect'),
      basic('Ellipse', '<circle cx="12" cy="12" r="8"/>', 'ellipse'),
      basic('Triangle', '<path d="M12 4l8 16H4z"/>', 'triangle'),
      basic('Star', '<path d="M12 3l2.5 6 6.5.5-5 4.2 1.6 6.3L12 17l-5.6 3 1.6-6.3-5-4.2 6.5-.5z"/>', 'star'),
      { label: 'Heart', get icon() { return ico('<path d="' + polyD('heart') + '"/>'); }, add: shp('heart') },
      basic('Hexagon', '<path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z"/>', 'polygon', { name: 'Hexagon', extra: { sides: 6 } }),
      basic('Pentagon', '<path d="M12 3l8.5 6.2-3.2 10H6.7L3.5 9.2z"/>', 'polygon', { name: 'Pentagon', extra: { sides: 5 } }),
      basic('Diamond', '<path d="M12 3l8 9-8 9-8-9z"/>', 'polygon', { name: 'Diamond', extra: { sides: 4 } }),
      basic('Plus', '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>', 'plus'),
      basic('Pie', '<path d="M12 12V3a9 9 0 1 1-9 9 9 9 0 0 1 2.6-6.4z"/>', 'pie'),
      basic('Semicircle', '<path d="M3 16a9 9 0 0 1 18 0z"/>', 'semicircle'),
      basic('Arc', '<path d="M18.5 17.5A8.5 8.5 0 1 0 5 16"/>', 'arc'),
      basic('Ring', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>', 'ring'),
      basic('Arrow', '<path d="M3 10h9V6l8 6-8 6v-4H3z"/>', 'arrow'),
      basic('Chevron', '<path d="M4 4h7l8 8-8 8H4l7-8z"/>', 'chevron'),
      basic('Trapezoid', '<path d="M7.5 5h9L21 19H3z"/>', 'trapezoid'),
      basic('Parallelogram', '<path d="M8 5h13l-5 14H3z"/>', 'parallelogram'),
      { label: 'Line', icon: ico('<path d="M4 12h16"/>'), add: shp('line') },
      basic('Polygon', '<path d="M12 3l8.5 6.2-3.2 10H6.7L3.5 9.2z"/><circle cx="12" cy="12" r="1.6"/>', 'polygon'),
    ].concat(LIB_SHAPES.map(function (s) {
      return { label: s[1], get icon() { return icoPoly(s[0]); }, add: shp(s[0], { name: s[1] }) };
    })) },
    { key: 'media', label: 'Media', icon: icoMulti(
      '<defs>'
      + '<linearGradient id="fm-ic-sky" x1="12" y1="5" x2="12" y2="19" gradientUnits="userSpaceOnUse">'
      + '<stop offset="0" stop-color="#3E8CC4"/><stop offset="1" stop-color="#22557E"/></linearGradient>'
      + '<linearGradient id="fm-ic-hill" x1="12" y1="14" x2="12" y2="19" gradientUnits="userSpaceOnUse">'
      + '<stop offset="0" stop-color="#7BEBA6"/><stop offset="1" stop-color="#2FB765"/></linearGradient>'
      + '</defs>'
      + '<path d="M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" fill="url(#fm-ic-sky)" stroke="none"/>'
      + '<circle cx="8.4" cy="10.2" r="2.1" fill="#FBBF24" stroke="none"/>'
      +
      '<path d="M3 17L3 18.6L8.6 14.8L12.4 17.2L15.4 15.6L21 18.6L21 17A2 2 0 0 1 19 19L5 19A2 2 0 0 1 3 17Z" fill="url(#fm-ic-hill)" stroke="none"/>'
      + '<path class="am-hills" d="M4 17.7L8.6 14.8L12.4 17.2L15.4 15.6L20 18" fill="none" stroke="none"/>'
      + '<path d="M3 17V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10" stroke="#7CC9EA"/>'
      + '<path d="M3 17a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2" stroke="#4ADE80"/>'), options: function () {
      var base = [
        { label: 'Import media', icon: importIcon('fm-ic-imp'), add: fileImport },
        { label: 'Ask & edit', icon: ico(
          '<path d="M20.2 11.3c0 3.5-3.4 6.3-7.6 6.3-.9 0-1.8-.13-2.6-.37L5.3 18.8l1.2-3.1A5.9 5.9 0 0 1 5 11.3C5 7.8 8.4 5 12.6 5s7.6 2.8 7.6 6.3Z"/>'
          + '<path d="M9.7 11.3h.01M12.6 11.3h.01M15.5 11.3h.01" stroke-linecap="round" stroke-width="2.2"/>'),
          add: function () { FM.aiChat && FM.aiChat.show(); } },
      ];
      libEntries(false).forEach(function (o) { base.push(o); });
      return base;
    } },
    { key: 'audio', label: 'Audio', icon: icoMulti(
      '<defs><linearGradient id="fm-ic-au" x1="20" y1="4" x2="6" y2="20" gradientUnits="userSpaceOnUse">'
      + '<stop offset="0" stop-color="#FBC2E7"/><stop offset="1" stop-color="#E8438F"/></linearGradient></defs>'
      + '<path d="M9 18V6l10-2v12" stroke="url(#fm-ic-au)"/>'
      + '<circle cx="6.5" cy="18" r="2.5" stroke="url(#fm-ic-au)"/>'
      + '<circle cx="16.5" cy="16" r="2.5" stroke="url(#fm-ic-au)"/>'), options: function () {
      return [
        { label: 'Import audio', icon: importIcon('fm-ic-impau'), add: audioImport },
        { label: 'Sound effects', icon: icoMulti(
          '<defs><linearGradient id="fm-ic-sfx" x1="20" y1="4" x2="6" y2="20" gradientUnits="userSpaceOnUse">'
          + '<stop offset="0" stop-color="#ffffff" stop-opacity="1"/><stop offset="1" stop-color="#ffffff" stop-opacity=".62"/></linearGradient></defs>'
          + '<path d="M4 9.5h3.2L12 5.4v13.2L7.2 14.5H4z" stroke="url(#fm-ic-sfx)" stroke-linejoin="round"/>'
          + '<path d="M15.4 9.2a4 4 0 0 1 0 5.6" stroke="url(#fm-ic-sfx)" stroke-linecap="round"/>'
          + '<path d="M18.1 6.6a7.7 7.7 0 0 1 0 10.8" stroke="url(#fm-ic-sfx)" stroke-linecap="round"/>'),
          add: function () { if (FM.sfx) FM.sfx.open(); else if (FM.toast) FM.toast('Sound effects aren’t available'); } },
        { label: 'Record voice…', icon: icoMulti(
          '<defs><linearGradient id="fm-ic-mic" x1="20" y1="4" x2="6" y2="20" gradientUnits="userSpaceOnUse">'
          + '<stop offset="0" stop-color="#FBC2E7"/><stop offset="1" stop-color="#E8438F"/></linearGradient></defs>'
          + '<rect x="9" y="2.6" width="6" height="11" rx="3" stroke="url(#fm-ic-mic)"/>'
          + '<path d="M5.8 11.2v.6a6.2 6.2 0 0 0 12.4 0v-.6" stroke="url(#fm-ic-mic)"/>'
          + '<path d="M12 18v3.2M8.6 21.2h6.8" stroke="url(#fm-ic-mic)"/>'),
          add: function () { if (FM.voiceRec) FM.voiceRec.open(); else if (FM.toast) FM.toast('Voice recording isn’t available'); } },
      ].concat(libEntries(true));
    } },
    { key: 'template', label: 'Template', icon: ico(
      (FM.ICON && FM.ICON.template) || ''), options: function () {
      var out = (FM.templates ? FM.templates.list() : []).map(function (t) {
        return { label: t.name, thumb: t.thumb || null, templateId: t.id,
          icon: ico((FM.ICON && FM.ICON.template) || ''),
          add: async function () { const ok = await FM.templates.insertInto(t.id); if (FM.toast) FM.toast(ok === false ? 'Template data missing. Re-save it from a project' : 'Inserted \u201c' + t.name + '\u201d'); } };
      });
      if (!out.length) out.push({ emptyPanel: {
        icon: 'template',
        title: 'No templates yet',
        lines: [] } });
      return out;
    } },
  ];

  var _startTab = null;
  var _ownTab = null, _ownPage = {};
  var A2R_LIB = '*';
  var A2R = {
    object: [['Write & draw', ['Text', 'Captions', 'Sketching']], ['Shape & group', ['Custom shape', 'New group', 'Custom elements']], ['Scene', ['Camera', 'Controller', 'Adjustment']]],
    media: [['', ['Import media', 'Ask & edit']], ['Your media', A2R_LIB, { kinds: true }]],
    audio: [['', ['Import audio', 'Record voice…']], ['', ['Sound effects'], { wave: 'Sound effects' }], ['Your audio', A2R_LIB]],
    template: [['Your templates', A2R_LIB, { help: '18-templates.md', title: 'How templates work', own: 'Templates are ready-made projects. Tap one to add it, then swap in your own clips and text.' }]],
  };
  function a2rShapeSpec(opts) {
    var more = LIB_SHAPES.map(function (s) { return s[1]; });
    var own = opts.map(function (o) { return o.label; }).filter(function (n) { return more.indexOf(n) < 0; });
    return [['Basic shapes', own, { ico: true }], ['More shapes', more, { ico: true }]];
  }
  var _shapeTop = 0;
  var A2R_WAVE = [[10, '#7fd4ff'], [18, '#86b8ff'], [30, '#b29bff'], [22, '#e39bff'], [40, '#f08fdc'], [52, '#ff8a9c'], [36, '#ffad7a'],
    [46, '#ffc266'], [60, '#f3ec52'], [44, '#9be88a'], [30, '#62e0c2'], [54, '#7fd4ff'], [38, '#86b8ff'], [26, '#b29bff'], [48, '#e39bff'],
    [34, '#f08fdc'], [20, '#ff8a9c'], [30, '#ffad7a'], [16, '#ffc266'], [24, '#f3ec52'], [12, '#9be88a']];
  function a2rWave() {
    var w = document.createElement('span'); w.className = 'am-wave'; w.setAttribute('aria-hidden', 'true');
    A2R_WAVE.forEach(function (b) { var i = document.createElement('i'); i.style.height = b[0] + 'px'; i.style.background = b[1]; w.appendChild(i); });
    return w;
  }
  var A2R_KIND = {
    photo: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="M3.6 17.2l5-4.4 3.4 2.9 3.1-2.6 5.3 4.4"/>',
    play: '<path d="M8 5.5v13l10-6.5z"/>',
  };
  function a2rMark(cls, inner) {
    var s = document.createElement('span'); s.className = cls; s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ico(inner);
    return s;
  }
  function a2rLib(o) { return !!(o && (o.mid || o.templateId)); }
  function a2rName(s) { s = String(s == null ? '' : s); return s.replace(/\.[^.]+$/, '') || s; }
  function a2rThumbPx(b) {
    var ic = b.querySelector(':scope > .addmenu-ic') || b, cs = getComputedStyle(ic);
    var w = parseFloat(cs.width) || ic.offsetWidth || 0, h = parseFloat(cs.height) || ic.offsetHeight || 0;
    return Math.round(Math.max(w, h) * (window.devicePixelRatio || 1));
  }
  function a2rHelpPage(help, back) {
    var page = document.createElement('div'); page.className = 'am-help';
    var row = document.createElement('div'); row.className = 'cs-backrow am-help-row';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'cs-backbtn am-help-back'; b.textContent = '‹';
    b.setAttribute('aria-label', 'Back');
    b.addEventListener('click', back);
    var t = document.createElement('div'); t.className = 'am-help-title'; t.textContent = help.title || '';
    row.appendChild(b); row.appendChild(t); page.appendChild(row);
    var body = document.createElement('div'); body.className = 'cs-helpbody am-help-body';
    var art = document.createElement('div'); art.className = 'cs-lesson am-help-lesson';
    var p = document.createElement('p'); p.className = 'tut-intro am-help-own'; p.textContent = help.own || '';
    art.appendChild(p); body.appendChild(art); page.appendChild(body);
    if (FM.tutorials && FM.tutorials.load && FM.tutorials.render) FM.tutorials.load(help.help).then(function (src) { if (art.isConnected) FM.tutorials.render(src, art); }, function () {});
    return page;
  }
  function a2rGroups(spec, opts, makeCard, key, onHelp) {
    var groups = spec.map(function (g) { return { label: g[0], lib: g[1] === A2R_LIB, names: g[1] === A2R_LIB ? [] : g[1], extra: g[2] || {}, items: [] }; });
    opts.forEach(function (o, i) {
      var at = -1, k;
      for (k = 0; k < groups.length && at < 0; k++) if (groups[k].lib ? a2rLib(o) : groups[k].names.indexOf(o.label) >= 0) at = k;
      for (k = groups.length - 1; k >= 0 && at < 0; k--) if (!groups[k].lib && !a2rLib(o)) at = k;
      if (at < 0) at = groups.length - 1;
      groups[at].items.push({ o: o, i: i });
    });
    var list = document.createElement('div'); list.className = 'am-groups' + (key ? ' g-' + key : '');
    list.dataset.tab = key || '';
    groups.forEach(function (g) {
      var sec = document.createElement('section'); sec.className = 'am-grp' + (g.lib ? ' am-grp--lib' : '');
      if (g.label) {
        var head = document.createElement('div'); head.className = 'am-grp-label';
        var nm = document.createElement('span'); nm.className = 'am-grp-name'; nm.textContent = g.label; head.appendChild(nm);
        if (g.lib) { var n = document.createElement('span'); n.className = 'am-grp-count'; n.textContent = String(g.items.length); head.appendChild(n); }
        if (g.extra.help && onHelp && !g.items.length) {
          var q = document.createElement('button'); q.type = 'button'; q.className = 'am-help-q'; q.textContent = '?';
          q.setAttribute('aria-label', g.extra.title || 'Help');
          q.addEventListener('click', function (ev) { ev.stopPropagation(); onHelp(g.extra); });
          head.appendChild(q);
        }
        sec.appendChild(head);
      }
      if (g.lib && !g.items.length) {
        var le = document.createElement('div'); le.className = 'am-lib-empty'; le.textContent = 'None yet';
        sec.appendChild(le);
      } else {
        var grid = document.createElement('div');
        grid.className = g.extra.ico ? 'addmenu-grid addmenu-grid--ico' : 'am-grp-grid' + (g.lib ? ' am-grp-grid--pics' : '');
        g.items.forEach(function (it) {
          var c = makeCard(it.o, it.i);
          if (g.extra.wave && g.extra.wave === it.o.label) c.appendChild(a2rWave());
          if (g.extra.kinds && it.o.mid && c.classList.contains('addmenu-media') && !c.classList.contains('addmenu-media--demo')) {
            var k = it.o.kind === 'video' ? 'play' : 'photo';
            c.appendChild(a2rMark('am-kind am-kind--' + k, A2R_KIND[k]));
          }
          if (g.lib && it.o.mid && !c.classList.contains('addmenu-media--demo')) {
            var word = c.querySelector(':scope > .addmenu-lbl');
            if (word) word.textContent = a2rName(it.o.label);
          }
          grid.appendChild(c);
        });
        sec.appendChild(grid);
      }
      list.appendChild(sec);
    });
    return list;
  }
  var MEM_KEY = 'fm.addmenu';
  function memGet() {
    try { var o = JSON.parse(localStorage.getItem(MEM_KEY)); return (o && typeof o === 'object') ? o : {}; }
    catch (e) { return {}; }
  }
  function memSet(o) { try { localStorage.setItem(MEM_KEY, JSON.stringify(o)); } catch (e) {} }
  function knownTab(k) { for (var i = 0; i < TABS.length; i++) if (TABS[i].key === k) return k; return null; }
  function rememberTab(k) {
    var m = memGet();
    var stale = ('page' in m);
    if (m.tab === k && !stale) return;
    m.tab = k; delete m.page; memSet(m);
  }
  var _page = {};
  function rememberPage(k, i) { _page[k] = i; }
  function rememberedPage(k) { var i = +_page[k]; return (isFinite(i) && i > 0) ? i : 0; }
  var FIT_DOTS = 26;
  var LIB_ROW_H = 63, LIB_GAP = 8, LIB_PITCH = LIB_ROW_H + LIB_GAP;
  var _fitRO = null;
  function fmtDur(s) {
    s = Math.max(0, Math.round(s || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function demo() { return !!(FM.settings && FM.settings.get('demoMode')); }
  if (FM.settings && FM.settings.onChange) FM.settings.onChange(function () {
    var on = demo();
    [].forEach.call(document.querySelectorAll('.addmenu'), function (r) {
      if (r._amRedraw && (r._amDemo !== on || r._amOld !== !newDrawings())) r._amRedraw();
    });
  });
  function lookOn() { return (FM.newLook && FM.newLook.on && FM.newLook.on()) || ''; }
  try {
    window.addEventListener('fm-look', function () {
      var on = lookOn();
      [].forEach.call(document.querySelectorAll('.addmenu--sheet'), function (r) {
        if (r._amRedraw && r._amLook !== on) r._amRedraw();
      });
    });
  } catch (e) {}
  var BY_LABEL = {
    'Import audio': '150, 160, 176',
    'Import media': '150, 160, 176',
    'Ask & edit': '240, 200, 90',
    'Sound effects': 'RAINBOW',
    'Record voice…': '235, 70, 70',
    'Record voice': '235, 70, 70',
    'Text': '79, 163, 255',
    'Captions': '236, 122, 214',
    'Sketching': '250, 248, 45',
    'Custom shape': '255, 186, 74',
    'Camera': '156, 124, 255',
    'Controller': '255, 118, 140',
    'Adjustment': '84, 226, 190',
    'New group': '110, 205, 125',
    'Custom elements': 'MULTI',
  };
  var TINTS_ELEMENT = [
    '86, 214, 255',
    '236, 122, 214',
    '150, 230, 110',
    '255, 186, 74',
    '132, 142, 255',
    '255, 118, 140',
    '84, 226, 190',
    '110, 168, 255',
  ];
  var TINTS_MEDIA = ['150, 160, 176', '240, 200, 90', '120, 190, 240'];
  var TINTS_AUDIO = ['150, 160, 176', '160, 140, 235', '235, 70, 70'];
  var GOLDEN = 137.508, HUE0 = 14;
  var TONES = [
    { s: 0.82, l: 0.64 },
    { s: 0.56, l: 0.50 },
    { s: 0.94, l: 0.76 },
    { s: 0.48, l: 0.70 },
  ];
  function hsl2rgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    var f = function (t) {
      t = (t + 1) % 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(function (v) { return Math.round(v * 255); }).join(', ');
  }
  function tintFor(i) {
    var t = TONES[i % TONES.length];
    return hsl2rgb(HUE0 + i * GOLDEN, t.s, t.l);
  }
  FM._addTints = function (n) {
    var out = [], k = Math.max(1, n || 24);
    for (var i = 0; i < k; i++) out.push(tintFor(i));
    return out;
  };
  var NAME_BREAKS = {
    Squircle: 'Squir\u00ADcle', Rectangle: 'Rect\u00ADangle', Triangle: 'Tri\u00ADangle', Hexagon: 'Hexa\u00ADgon', Pentagon: 'Penta\u00ADgon',
    Diamond: 'Dia\u00ADmond', Semicircle: 'Semi\u00ADcircle', Chevron: 'Chev\u00ADron', Trapezoid: 'Trape\u00ADzoid', Parallelogram: 'Paral\u00ADlelo\u00ADgram',
    Polygon: 'Poly\u00ADgon', Snowflake: 'Snow\u00ADflake', Droplet: 'Drop\u00ADlet', Sparkle: 'Spar\u00ADkle', Pushpin: 'Push\u00ADpin',
    Bookmark: 'Book\u00ADmark', Umbrella: 'Um\u00ADbrella', Magnifier: 'Magni\u00ADfier', Envelope: 'Enve\u00ADlope', Starburst: 'Star\u00ADburst',
  };
  function nameFits(lb, most) {
    var r = lb.getBoundingClientRect(), s = getComputedStyle(lb);
    var left = r.left + (parseFloat(s.paddingLeft) || 0) - 0.01, right = r.right - (parseFloat(s.paddingRight) || 0) + 0.01;
    var rg = document.createRange(); rg.selectNodeContents(lb);
    var rs = rg.getClientRects(), tops = [];
    for (var i = 0; i < rs.length; i++) {
      if (!(rs[i].width > 0)) continue;
      if (rs[i].left < left || rs[i].right > right) return false;
      var t = Math.round(rs[i].top);
      if (tops.indexOf(t) < 0) tops.push(t);
    }
    return tops.length >= 1 && tops.length <= most && lb.scrollWidth <= lb.clientWidth;
  }
  function fitNames(scope) {
    if (!scope || !scope.isConnected) return;
    var lbs = Array.prototype.slice.call(scope.querySelectorAll('.addmenu-grid--ico > .addmenu-card > .addmenu-lbl'));
    if (!lbs.length || !(lbs[0].getBoundingClientRect().width > 0)) return;
    lbs.forEach(function (lb) {
      var c = lb.parentNode;
      lb.classList.remove('am-name--10', 'am-name--2l');
      if (lb.textContent !== c.title) lb.textContent = c.title;
      c.removeAttribute('aria-label');
    });
    var over = lbs.filter(function (lb) { return !nameFits(lb, 1); });
    over.forEach(function (lb) { lb.classList.add('am-name--10'); });
    over = over.filter(function (lb) { return !nameFits(lb, 1); });
    over.forEach(function (lb) {
      var c = lb.parentNode, soft = NAME_BREAKS[c.title];
      lb.classList.add('am-name--2l');
      if (soft) { lb.textContent = soft; c.setAttribute('aria-label', c.title); }
    });
  }
  function watchNames(root, el) {
    if (root._amNameRO) { root._amNameRO.disconnect(); root._amNameRO = null; }
    if (!el) return;
    fitNames(el);
    if (!window.ResizeObserver) return;
    var ro = new ResizeObserver(function () { if (!el.isConnected) { ro.disconnect(); return; } fitNames(el); });
    ro.observe(el); root._amNameRO = ro;
  }
  function fitTabs(root) {
    var bar = root.querySelector('.addmenu-tabs');
    if (!bar) return;
    var lbs = Array.prototype.slice.call(bar.querySelectorAll('.addmenu-tab .addmenu-lbl'));
    bar.classList.remove('am-tabs--snug');
    lbs.forEach(function (lb) { lb.classList.remove('am-name--10'); });
    if (!root.classList.contains('addmenu--a2r') || !lbs.length || !(bar.getBoundingClientRect().width > 0)) return;
    var over = lbs.filter(function (lb) { return !nameFits(lb, 1); });
    over.forEach(function (lb) { lb.classList.add('am-name--10'); });
    if (root.classList.contains('addmenu--panel') && over.some(function (lb) { return !nameFits(lb, 1); })) bar.classList.add('am-tabs--snug');
  }
  var FIXED_BREAKS = { Sketching: 'Sketch\u00ADing', Controller: 'Control\u00ADler', Adjustment: 'Adjust\u00ADment', Captions: 'Cap\u00ADtions' };
  function fitFixed(scope) {
    if (!scope || !scope.isConnected) return;
    var lbs = Array.prototype.slice.call(scope.querySelectorAll('.am-grp:not(.am-grp--lib) > .am-grp-grid > .addmenu-card > .addmenu-lbl'));
    if (!lbs.length || !(lbs[0].getBoundingClientRect().width > 0)) return;
    lbs.forEach(function (lb) {
      var c = lb.parentNode;
      lb.classList.remove('am-name--down'); lb.style.removeProperty('font-size');
      if (lb.textContent !== c.title) lb.textContent = c.title;
      c.removeAttribute('aria-label');
    });
    var over = lbs.filter(function (lb) { return !nameFits(lb, 2); });
    var px = over.map(function (lb) { return parseFloat(getComputedStyle(lb).fontSize) || 0; });
    over.forEach(function (lb, i) { lb.classList.add('am-name--down'); lb.style.fontSize = (px[i] - 1) + 'px'; });
    over = over.filter(function (lb) { return !nameFits(lb, 2); });
    over.forEach(function (lb) {
      var c = lb.parentNode, soft = FIXED_BREAKS[c.title];
      if (soft) { lb.textContent = soft; c.setAttribute('aria-label', c.title); }
    });
  }
  function watchFixed(root, el) {
    if (root._amFixedRO) { root._amFixedRO.disconnect(); root._amFixedRO = null; }
    if (!el) return;
    fitFixed(el);
    if (!window.ResizeObserver) return;
    var w0 = el.clientWidth;
    var ro = new ResizeObserver(function () {
      if (!el.isConnected) { ro.disconnect(); return; }
      var w = el.clientWidth;
      if (w === w0) return;
      w0 = w; fitFixed(el);
    });
    ro.observe(el); root._amFixedRO = ro;
  }
  var STAY_LID = 8;
  function watchStay(root, body, list) {
    if (root._amStayRO) { root._amStayRO.disconnect(); root._amStayRO = null; }
    body.onscroll = null; body.style.scrollPaddingTop = '';
    var all = list ? Array.from(list.children) : [], lib = all.filter(function (g) { return g.classList.contains('am-grp--lib'); })[0];
    var own = lib ? all.slice(0, all.indexOf(lib)) : [], one = lib ? lib.querySelector('.addmenu-card') : null;
    if (!own.length || !one) return;
    function under() { list.classList.toggle('am-under', body.scrollTop > 0); }
    function place() {
      own.forEach(function (g) { g.classList.remove('am-stay', 'am-stay--last'); });
      var foot = 0, stay = [], pad = parseFloat(getComputedStyle(body).paddingTop) || 0;
      own.every(function (g) {
        var at = g.offsetTop, end = at + g.offsetHeight;
        if (end + STAY_LID + one.offsetHeight > body.clientHeight) return false;
        stay.push([g, at - pad, at - foot]); foot = end;
        return true;
      });
      stay.forEach(function (s, i) {
        s[0].style.setProperty('--am-at', s[1] + 'px'); s[0].style.setProperty('--am-lid', s[2] + 'px');
        s[0].classList.add('am-stay'); s[0].classList.toggle('am-stay--last', i === stay.length - 1);
      });
      body.style.scrollPaddingTop = stay.length ? foot + STAY_LID + 'px' : '';
      under();
    }
    place(); body.onscroll = under;
    if (!window.ResizeObserver) return;
    var ro = new ResizeObserver(function () { if (!list.isConnected) { ro.disconnect(); return; } place(); });
    ro.observe(body); ro.observe(list); root._amStayRO = ro;
  }
  function card(item, cls, iconOnly, tint, thumbAt) {
    var b = document.createElement('button');
    b.className = cls; b.type = 'button';
    if (tint === 'RAINBOW') { b.classList.add('addmenu-card--rainbow'); tint = '255, 138, 61'; }
    else if (tint === 'MULTI') { b.classList.add('addmenu-card--multi'); tint = '172, 158, 196'; }
    if (tint) b.style.setProperty('--am-tint', tint);
    var hidden = item.mid && demo();
    var label = hidden ? (item.kind === 'video' ? 'Video' : item.kind === 'audio' ? 'Audio' : 'Photo') : item.label;
    b.title = label;
    var ic = document.createElement('span'); ic.className = 'addmenu-ic';
    ic.innerHTML = item.emoji ? '<span class="add-emoji">' + item.emoji + '</span>' : item.icon;
    b.appendChild(ic);
    if (item.mid && !hidden && FM.mediaLib) {
      b.classList.add('addmenu-media');
      var putThumb = function (url) {
        if (!url || !b.isConnected) return;
        var img = document.createElement('img');
        img.src = url; img.alt = ''; img.className = 'addmenu-thumb';
        b.insertBefore(img, b.firstChild);
        b.classList.add('has-thumb');
      };
      if (thumbAt) Promise.resolve().then(function () { if (b.isConnected) return FM.mediaLib.getThumb(item.mid, { px: thumbAt(b) }); }).then(putThumb);
      else FM.mediaLib.getThumb(item.mid).then(putThumb);
      if ((item.kind === 'video' || item.kind === 'audio') && item.dur) {
        var d = document.createElement('span'); d.className = 'addmenu-dur'; d.textContent = fmtDur(item.dur);
        b.appendChild(d);
      }
    }
    if (item.mid && hidden) b.classList.add('addmenu-media', 'addmenu-media--demo');
    if (item.thumb && typeof item.thumb === 'string') {
      var timg = document.createElement('img');
      timg.src = item.thumb; timg.alt = ''; timg.className = 'addmenu-thumb';
      b.insertBefore(timg, b.firstChild);
      b.classList.add('addmenu-media', 'has-thumb');
    }
    if (!iconOnly) {
      var lb = document.createElement('span'); lb.className = 'addmenu-lbl';
      lb.textContent = label;
      b.appendChild(lb);
    }
    return b;
  }
  FM._instantLabels = function () { return INSTANT.map(function (o) { return o.label; }); };
  FM._tabLabels = function () { return TABS.map(function (t) { return t.label; }); };
  FM._tileTints = function () { return Object.keys(BY_LABEL); };
  function emptyPanel(spec) {
    var box = document.createElement('div'); box.className = 'am-empty';
    var m = document.createElement('div'); m.className = 'am-empty-mark';
    var d = spec.icon && FM.drawnIcon ? FM.drawnIcon(spec.icon) : null;
    if (d) m.appendChild(d); else m.textContent = spec.mark || '\u25F1';
    var t = document.createElement('div'); t.className = 'am-empty-title'; t.textContent = spec.title || '';
    box.appendChild(m); box.appendChild(t);
    (spec.lines || []).forEach(function (line) {
      var p = document.createElement('p'); p.textContent = line; box.appendChild(p);
    });
    return box;
  }

  FM.addMenu = {
    _emptyPanel: emptyPanel,
    _tabs: function () { return TABS; },
    photoIcon: ico(A2R_KIND.photo),
    _tileHue: function (label) { return BY_LABEL[label] || null; },
    shapeLabel: function (key) {
      for (var i = 0; i < LIB_SHAPES.length; i++) if (LIB_SHAPES[i][0] === key) return LIB_SHAPES[i][1];
      if (key === 'rect') return 'Rectangle';
      return key.charAt(0).toUpperCase() + key.slice(1);
    },
    shapeTile: function (layer) {
      var tab = TABS.filter(function (t) { return t.key === 'shape'; })[0], name = String(layer.name || '').replace(/( copy| \d+)+$/, ''), hit = null;
      ((tab && tab.options) || []).forEach(function (o) { var f = o.add, own = f && f.shapeOpts; if (!hit && f && f.shape === layer.shape && (own ? own.name === name : name === o.label || name.toLowerCase() === f.shape)) hit = own || {}; });
      return hit;
    },
    render: function (container, opts) {
      opts = opts || {};
      var own = Array.isArray(opts.tabs), tabs = TABS;
      if (own) {
        tabs = opts.tabs.map(function (s) {
          var k = typeof s === 'string' ? s : (s && s.key), base = null;
          for (var i = 0; i < TABS.length; i++) if (TABS[i].key === k) base = TABS[i];
          if (!base) return null;
          return (s && typeof s === 'object' && s.options) ? Object.assign({}, base, { options: s.options }) : base;
        }).filter(Boolean);
        if (!tabs.length) { own = false; tabs = TABS; }
      }
      var ownTab = function (k) { for (var i = 0; i < tabs.length; i++) if (tabs[i].key === k) return k; return null; };
      var remTab = own ? function (k) { _ownTab = k; } : rememberTab;
      var remPage = own ? function (k, i) { _ownPage[k] = i; } : rememberPage;
      var remdPage = own ? function (k) { var i = +_ownPage[k]; return (isFinite(i) && i > 0) ? i : 0; } : rememberedPage;
      var variant = opts.variant || 'panel';
      var after = function () { if (opts.onAfterAdd) opts.onAfterAdd(); };
      var asks = function () { if (opts.onPick) opts.onPick(); else after(); };
      container.innerHTML = '';

      var root = document.createElement('div');
      root.className = 'addmenu addmenu--' + variant;

      var main = document.createElement('div'); main.className = 'addmenu-main';
      var tabsEl = document.createElement('div'); tabsEl.className = 'addmenu-tabs';
      var bodyEl = document.createElement('div'); bodyEl.className = 'addmenu-body';
      var pinnedEl = document.createElement('div'); pinnedEl.className = 'addmenu-pinned';
      if (own && opts.tab && ownTab(opts.tab)) _ownTab = opts.tab;
      var active = own ? (ownTab(_ownTab) || tabs[0].key) : (_startTab || knownTab(memGet().tab) || TABS[0].key);
      if (!own) _startTab = null;
      remTab(active);
      var fitOn = variant === 'panel' && (!window.matchMedia || window.matchMedia('(min-width: 701px)').matches);
      var host = fitOn ? (opts.host || (container.closest ? container.closest('.panel') : null)) : null;
      var a2rPcAble = fitOn && !own;
      function fitBox(reserve) {
        if (!host || !host.clientHeight || !bodyEl.isConnected) return null;
        var pr = host.getBoundingClientRect(), br = bodyEl.getBoundingClientRect();
        var top = br.top - pr.top - host.clientTop + host.scrollTop;
        var padB = parseFloat(getComputedStyle(container).paddingBottom) || 0;
        var h = host.clientHeight - top - padB - reserve - 2;
        var w = bodyEl.clientWidth;
        return (w > 40 && h > 20) ? { w: w, h: h } : null;
      }
      function tabsSettled() {
        if (!host || !host.clientHeight || !tabsEl.isConnected) return true;
        var pr = host.getBoundingClientRect(), tr = tabsEl.getBoundingClientRect();
        var gap = parseFloat(getComputedStyle(main).rowGap) || 0;
        var top = tr.bottom - pr.top - host.clientTop + host.scrollTop + gap;
        var padB = parseFloat(getComputedStyle(container).paddingBottom) || 0;
        var h = host.clientHeight - top - padB - 2, w = bodyEl.clientWidth;
        var el = tabs[0], n = (typeof el.options === 'function' ? el.options() : (el.options || [])).length;
        return FM.tileFit.settled((n && w > 40 && h > 20) ? FM.tileFit.plan(n, w, h) : null);
      }
      function applyPlan(plan, box) {
        root.classList.toggle('addmenu--fit', !!plan);
        if (plan && box) root.dataset.amFit = Math.round(box.w) + 'x' + Math.round(box.h) + ' ' + plan.cols + 'c' + plan.rows + 'r';
        else delete root.dataset.amFit;
        FM.tileFit.apply(root, plan, box);
      }

      function drawBody() {
        root._amOld = !newDrawings();
        root._amDemo = demo();
        bodyEl.innerHTML = '';
        pinnedEl.innerHTML = '';
        pinnedEl.classList.remove('is-on');
        var a2rPc = a2rPcAble && !!lookOn();
        var a2rOn = (variant === 'sheet' && !own && !!lookOn()) || a2rPc;
        if (!a2rOn) root._a2rHelp = null;
        root.classList.toggle('addmenu--a2r', a2rOn);
        fitTabs(root);
        root._amLook = lookOn();
        bodyEl.classList.remove('addmenu-body--groups');
        watchStay(root, bodyEl, null);
        var tabsIco0 = root.classList.contains('addmenu--tabs-ico');
        root.classList.remove('addmenu--tabs-ico');
        if (fitOn && !a2rPc && FM.tileFit.TAB_WORDS_GO && !tabsSettled()) root.classList.add('addmenu--tabs-ico');
        if (a2rPc) applyPlan(null, null);
        if (tabsIco0 !== root.classList.contains('addmenu--tabs-ico')) placeGlint();
        var tab = tabs.filter(function (t) { return t.key === active; })[0] || tabs[0];
        var opts = typeof tab.options === 'function' ? tab.options() : (tab.options || []);
        var tabOpts = opts;
        if (opts.length === 1 && opts[0].emptyPanel && !(a2rOn && A2R[tab.key])) {
          var epPager = document.createElement('div'); epPager.className = 'addmenu-pager';
          var epPage = document.createElement('div'); epPage.className = 'addmenu-page';
          epPage.appendChild(emptyPanel(opts[0].emptyPanel));
          epPager.appendChild(epPage);
          bodyEl.appendChild(epPager);
          return;
        }
        var splitTab = (tab.key === 'media' || tab.key === 'audio');
        var pinnedOpts = [];
        var stripAlways = splitTab && variant === 'sheet' && !own;
        if (splitTab && (stripAlways || opts.some(function (o) { return o.mid; }))) {
          pinnedOpts = opts.filter(function (o) { return !o.mid; });
          opts = opts.filter(function (o) { return o.mid; });
        }
        var isLib = !!(splitTab && pinnedOpts.length > 0);
        bodyEl.classList.toggle('addmenu-body--lib', isLib);
        var iconOnly = tab.key === 'shape';
        function makeCard(o, idx) {
          var pal = tab.key === 'object' ? TINTS_ELEMENT
                  : tab.key === 'media' ? TINTS_MEDIA
                  : tab.key === 'audio' ? TINTS_AUDIO
                  : null;
          var byName = BY_LABEL[o.label];
          var tint = (o.mid || o.thumb) ? null : (byName || (pal ? pal[idx % pal.length] : tintFor(idx)));
          var soft = tab.key === 'object' ? ' addmenu-card--soft' : '';
          var c = card(o, 'addmenu-card' + (iconOnly ? ' addmenu-card--ico' : '') + soft, iconOnly && !a2rOn, tint, a2rOn ? a2rThumbPx : null);
          if (o.add && o.add.picks) c.dataset.picks = '';
          c.addEventListener('click', function () { if (!c._longPressed) { o.add(); if (o.add.picks) asks(); else after(); } c._longPressed = false; });
          if (o.elementId) c.addEventListener('contextmenu', function (ev) {
            ev.preventDefault();
            if (confirm('Delete element \u201c' + o.label + '\u201d?')) { FM.elements.remove(o.elementId); drawBody(); }
          });
          if (o.mid) {
            var forget = function () {
              if (!confirm('Remove this from your media library?\n\nProjects already using it keep it.')) return;
              FM.mediaLib.remove(o.mid); drawBody();
            };
            c.addEventListener('contextmenu', function (ev) { ev.preventDefault(); forget(); });
            var t = null, hx = 0, hy = 0;
            var cancel = function () { if (t) { clearTimeout(t); t = null; } };
            c.addEventListener('pointerdown', function (ev) { cancel(); hx = ev.clientX; hy = ev.clientY; t = setTimeout(function () { c._longPressed = true; t = null; forget(); setTimeout(function () { c._longPressed = false; }, 400); }, 550); });
            ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { c.addEventListener(ev, cancel); });
            if (a2rOn && !a2rPc) c.addEventListener('pointermove', function (ev) { if (t && Math.hypot(ev.clientX - hx, ev.clientY - hy) > 6) cancel(); });
          }
          return c;
        }
        if (a2rOn && A2R[tab.key]) {
          pinnedOpts = [];
          bodyEl.classList.remove('addmenu-body--lib');
          bodyEl.classList.add('addmenu-body--groups');
          var a2rHelp = root._a2rHelp && root._a2rHelp.tab === tab.key ? root._a2rHelp.help : null;
          if (a2rHelp) { bodyEl.appendChild(a2rHelpPage(a2rHelp, function () { root._a2rHelp = null; drawBody(); })); return; }
          bodyEl.appendChild(a2rGroups(A2R[tab.key], tabOpts.filter(function (o) { return !o.emptyPanel; }), makeCard, tab.key,
            function (help) { root._a2rHelp = { tab: tab.key, help: help }; drawBody(); }));
          if (tab.key === 'object' && FM.quickAdd && FM.quickAdd.here()) bodyEl.lastChild.appendChild(FM.quickAdd.door(after));
          watchFixed(root, bodyEl.lastChild);
          watchStay(root, bodyEl, bodyEl.lastChild);
          return;
        }
        if (a2rPc && tab.key === 'shape') {
          var shapes = a2rGroups(a2rShapeSpec(opts), opts, makeCard, tab.key);
          bodyEl.appendChild(shapes);
          watchNames(root, shapes);
          Promise.resolve().then(function () { if (shapes.parentNode === bodyEl) bodyEl.scrollTop = _shapeTop; });
          return;
        }
        if (pinnedOpts.length) {
          var pgrid = document.createElement('div');
          pgrid.className = 'addmenu-grid addmenu-grid--pinned';
          pinnedOpts.forEach(function (o, j) { pgrid.appendChild(makeCard(o, j)); });
          pinnedEl.appendChild(pgrid);
          pinnedEl.classList.add('is-on');
        }
        var plan = null, box = null;
        if (fitOn && !a2rPc) {
          var pictures = opts.some(function (o) { return o.mid || o.thumb; });
          var ladder = iconOnly ? ['ico'] : pictures ? ['stack'] : FM.tileFit.LADDER;
          var fitOpts = { ladder: ladder };
          if (tab.key === 'media' && !pinnedOpts.length) fitOpts.fill = true;
          if (ladder.indexOf('row') >= 0) fitOpts.word = FM.tileFit.wordPx(opts.map(function (o) { return o.label; }), tabsEl.querySelector('.addmenu-lbl'));
          var box0 = fitBox(0), p0 = box0 && FM.tileFit.plan(opts.length, box0.w, box0.h, fitOpts);
          if (p0 && p0.pages === 1) { plan = p0; box = box0; }
          else {
            var boxD = fitBox(FIT_DOTS), pD = boxD && FM.tileFit.plan(opts.length, boxD.w, boxD.h, fitOpts);
            if (pD) { plan = pD; box = boxD; }
          }
        }
        applyPlan(plan, box);
        var sheetish = variant === 'sheet' || a2rPc;
        var COLS = iconOnly ? (sheetish ? 5 : 6) : (sheetish ? 3 : 5);
        var perPage = plan ? plan.perPage : (iconOnly ? (sheetish ? 15 : 18) : (sheetish ? 9 : 12));
        if (isLib) {
          if (plan) perPage = plan.perPage;
          else if (fitOn) {
            var lb = fitBox(FIT_DOTS) || fitBox(0);
            var rows = lb ? Math.max(1, Math.min(3, Math.floor((lb.h + LIB_GAP) / LIB_PITCH))) : 1;
            perPage = Math.max(1, rows * COLS);
          }
          else perPage = Math.max(1, 3 * COLS);
        }
        var pager = document.createElement('div'); pager.className = 'addmenu-pager';
        var picsPage = variant === 'sheet' && (tab.key === 'template' || (!own && opts.some(function (o) { return o.mid || o.thumb; })));
        if (stripAlways && !opts.length) {
          var lePage = document.createElement('div'); lePage.className = 'addmenu-page';
          var le = document.createElement('div'); le.className = 'am-lib-empty';
          le.textContent = 'No imports yet';
          lePage.appendChild(le); pager.appendChild(lePage);
        }
        for (var i = 0; i < opts.length; i += perPage) {
          var page = document.createElement('div'); page.className = 'addmenu-page';
          var grid = document.createElement('div'); grid.className = 'addmenu-grid' + (iconOnly ? ' addmenu-grid--ico' : '');
          var pageOpts = opts.slice(i, i + perPage);
          pageOpts.forEach(function (o, j) { grid.appendChild(makeCard(o, i + j)); });
          var _rows = Math.ceil(pageOpts.length / COLS);
          if (picsPage) grid.classList.add('addmenu-grid--pics');
          else if (_rows >= 2) grid.classList.add('addmenu-grid--fill');
          else if (pageOpts.length >= 1) grid.classList.add('addmenu-grid--fill', 'addmenu-grid--cols2');
          page.appendChild(grid); pager.appendChild(page);
        }
        var a2rPage = null;
        if (a2rOn && tab.key === 'shape') {
          var shHead = document.createElement('div'); shHead.className = 'am-grp-label am-shape-head';
          var shName = document.createElement('span'); shName.className = 'am-grp-name'; shName.textContent = 'Basic shapes';
          a2rPage = document.createElement('span'); a2rPage.className = 'am-page-count fm-sr-only';
          shHead.appendChild(shName); shHead.appendChild(a2rPage);
          bodyEl.appendChild(shHead);
        }
        bodyEl.appendChild(pager);
        watchNames(root, a2rOn && tab.key === 'shape' ? pager : null);
        var pageCount = Math.max(1, Math.ceil(opts.length / perPage));
        var startPage = Math.min(remdPage(active), pageCount - 1);
        if (a2rPage) a2rPage.textContent = 'Page ' + (startPage + 1) + ' of ' + pageCount;
        var settled = false;
        if (pageCount > 1) {
          var dots = document.createElement('div'); dots.className = 'addmenu-dots';
          var pcPager = variant === 'panel';
          var mkArrow = null;
          if (pcPager) {
            dots.className += ' addmenu-dots--pc';
            mkArrow = function (dir, glyph, label) {
              var b = document.createElement('button');
              b.type = 'button'; b.className = 'addmenu-pgbtn'; b.title = label;
              b.setAttribute('aria-label', label);
              b.textContent = glyph;
              b.addEventListener('click', function (ev) { ev.stopPropagation(); goTo(curPage() + dir); });
              return b;
            };
            dots.appendChild(mkArrow(-1, '‹', 'Previous page'));
          }
          for (var d = 0; d < pageCount; d++) {
            var dot = document.createElement('span');
            dot.className = 'addmenu-dot' + (d === startPage ? ' on' : '');
            dots.appendChild(dot);
          }
          if (pcPager) dots.appendChild(mkArrow(1, '›', 'Next page'));
          bodyEl.appendChild(dots);
          var markDots = function (idx) {
            var ds = dots.querySelectorAll('.addmenu-dot');
            for (var k = 0; k < ds.length; k++) ds[k].classList.toggle('on', k === idx);
            if (a2rPage) a2rPage.textContent = 'Page ' + (idx + 1) + ' of ' + pageCount;
          };
          var curPage = function () { return Math.round(pager.scrollLeft / Math.max(1, pager.clientWidth)); };
          var goTo = function (i) {
            i = Math.max(0, Math.min(pageCount - 1, i));
            if (!pager.clientWidth) return;
            pager.scrollLeft = i * pager.clientWidth;
            remPage(active, i);
            markDots(i);
          };
          if (pcPager) {
            dots.addEventListener('click', function (ev) {
              if (ev.target.closest && ev.target.closest('.addmenu-pgbtn')) return;
              var ds = dots.querySelectorAll('.addmenu-dot');
              var bestI = 0, bestD = Infinity;
              for (var k = 0; k < ds.length; k++) {
                var r = ds[k].getBoundingClientRect();
                var dx = Math.abs(ev.clientX - (r.left + r.width / 2));
                if (dx < bestD) { bestD = dx; bestI = k; }
              }
              goTo(bestI);
            });
            var wheelAt = 0;
            pager.addEventListener('wheel', function (ev) {
              if (Math.abs(ev.deltaX) >= Math.abs(ev.deltaY) || !ev.deltaY) return;
              var to = curPage() + (ev.deltaY > 0 ? 1 : -1);
              if (to < 0 || to > pageCount - 1) return;
              ev.preventDefault();
              var now = Date.now();
              if (now - wheelAt < 260) return;
              wheelAt = now;
              goTo(to);
            }, { passive: false });
          }
          pager.addEventListener('scroll', function () {
            var idx = curPage();
            markDots(idx);
            if (settled) remPage(active, idx);
          });
          var jump = function () {
            if (startPage > 0 && pager.isConnected && pager.clientWidth) pager.scrollLeft = startPage * pager.clientWidth;
            settled = true;
          };
          if (window.requestAnimationFrame) requestAnimationFrame(jump); else jump();
        }
      }
      function placeGlint() {
        var all = tabsEl.querySelectorAll('.addmenu-tab');
        for (var i = 0; i < all.length; i++) {
          var old = all[i].querySelector('.am-glint');
          if (old && old.parentNode) old.parentNode.removeChild(old);
          if (!all[i].classList.contains('active')) continue;
          FM.glintRing(all[i], 'am-glint');
        }
      }

      tabs.forEach(function (t) {
        var tb = document.createElement('button');
        tb.type = 'button'; tb.title = t.label;
        tb.className = 'addmenu-tab' + (t.key === active ? ' active' : ''); tb.dataset.key = t.key;
        tb.innerHTML = '<span class="addmenu-ic">' + t.icon + '</span><span class="addmenu-lbl">' + t.label + '</span>';
        if (!own && FM.tabOnHTML) tb.firstChild.insertAdjacentHTML('beforeend', FM.tabOnHTML(t.key));
        tb.addEventListener('click', function () {
          root._a2rHelp = null;
          active = t.key;
          remTab(active);
          var all = tabsEl.querySelectorAll('.addmenu-tab');
          for (var i = 0; i < all.length; i++) all[i].classList.remove('active');
          tb.classList.add('active');
          placeGlint();
          drawBody();
        });
        tabsEl.appendChild(tb);
      });
      if (!own && FM.tabSlide) FM.tabSlide(tabsEl, { tab: '.addmenu-tab', when: function () { return root.classList.contains('addmenu--a2r'); } });
      placeGlint();
      main.appendChild(tabsEl); main.appendChild(pinnedEl); main.appendChild(bodyEl);
      if (a2rPcAble) {
        bodyEl.addEventListener('scroll', function () { if (bodyEl.isConnected && bodyEl.querySelector(':scope > .am-groups[data-tab="shape"]')) _shapeTop = bodyEl.scrollTop; }, { passive: true });
        var more = document.createElement('button');
        var isShort = function () { return root.classList.contains('addmenu--a2r') && bodyEl.classList.contains('addmenu-body--groups') && getComputedStyle(more).display !== 'none'; };
        more.type = 'button'; more.className = 'am-more'; more.setAttribute('aria-label', 'Scroll to more tools'); more.title = 'Scroll to more tools';
        more.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
        more.addEventListener('click', function () { if (isShort()) bodyEl.scrollBy({ left: Math.max(120, Math.round(bodyEl.clientWidth * 0.8)), behavior: 'smooth' }); });
        main.appendChild(more);
        bodyEl.addEventListener('wheel', function (e) {
          if (!isShort() || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
          if (bodyEl.scrollHeight > bodyEl.clientHeight + 1) return;
          bodyEl.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
          e.preventDefault();
        }, { passive: false });
      }
      var side = document.createElement('div'); side.className = 'addmenu-side';
      root.appendChild(main); root.appendChild(side);
      container.appendChild(root);
      drawBody();
      root._amRedraw = drawBody;
      if (window.ResizeObserver) {
        var tabRO = new ResizeObserver(function () { if (!root.isConnected) { tabRO.disconnect(); return; } fitTabs(root); });
        tabRO.observe(tabsEl, { box: 'border-box' });
      }
      if (_fitRO) { _fitRO.disconnect(); _fitRO = null; }
      if (fitOn && host && window.ResizeObserver) {
        var sig = host.clientHeight + 'x' + host.clientWidth + 'x' + container.clientHeight;
        var ro = new ResizeObserver(function () {
          if (!root.isConnected) { ro.disconnect(); return; }
          var s = host.clientHeight + 'x' + host.clientWidth + 'x' + container.clientHeight;
          if (s === sig) return;
          sig = s;
          if (root.classList.contains('addmenu--a2r')) return;
          drawBody();
        });
        ro.observe(host);
        if (container !== host) ro.observe(container);
        _fitRO = ro;
      }
    },
    TAB_KEYS: TABS.map(function (t) { return t.key; }),
    startOn: function (key) { _startTab = knownTab(key); },
    openTab: function (key) {
      if (!key) return;
      _startTab = key;
      var hasSel = FM.scene && (FM.scene.selectedId || (FM.scene.selectedIds && FM.scene.selectedIds.length));
      if (hasSel && FM.selectLayer) FM.selectLayer(null);
      else if (FM.inspector) FM.inspector.refresh();
      var b = document.querySelector('.addmenu-tab[data-key="' + key + '"]');
      if (b && !b.classList.contains('active')) b.click();
      _startTab = null;
    },
    instant: function (i) { if (INSTANT[i]) INSTANT[i].add(); },
  };
})(window.FM);
