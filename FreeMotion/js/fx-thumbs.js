window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const SIZE = 96, FRAMES = 10, TICK_MS = 90;
  const PROJ = { width: SIZE, height: SIZE, fps: 30, duration: 2, background: '#151a24' };
  const R = 2, PX = SIZE * R;
  const PHOTOS = {};
  function photo(key) {
    let im = PHOTOS[key];
    if (im) return im;
    im = PHOTOS[key] = new Image();
    im.decoding = 'async';
    im.addEventListener('load', photosChanged);
    im.src = 'fx-art/' + key + '.jpg?v=2';
    return im;
  }
  let artFellBack = false;
  function photoArt(key, fallback) {
    return function (g, S) {
      const im = photo(key);
      if (im.complete && im.naturalWidth > 0) { g.drawImage(im, 0, 0, S, S); return; }
      artFellBack = true;
      fallback(g, S);
    };
  }
  function photoKeys() {
    const set = Object.create(null);
    Object.keys(PHOTO_OF).forEach(k => { set[k] = 1; });
    Object.keys(FILTER_SUBJECT).forEach(k => { set[FILTER_SUBJECT[k]] = 1; });
    Object.keys(SECTION_PHOTO).forEach(k => { set[SECTION_PHOTO[k]] = 1; });
    return Object.keys(set);
  }
  let preloaded = false;
  function preloadArt() { if (preloaded) return; preloaded = true; photoKeys().forEach(photo); }
  let photoSettle = 0;
  function photosChanged() {
    if (photoSettle) return;
    photoSettle = setTimeout(function () {
      photoSettle = 0;
      if (samples) Object.keys(samples).forEach(k => { if (k.indexOf(':') >= 0) delete samples[k]; });
      FM.fxThumbs.remountLive();
    }, 80);
  }
  const work = document.createElement('canvas');
  work.width = PX; work.height = PX;
  const wctx = work.getContext('2d', { willReadFrequently: true });
  function renderFrame(scene, t) { wctx.setTransform(1, 0, 0, 1, 0, 0); FM.renderScene(wctx, scene, t); }
  function snap() {
    const c = document.createElement('canvas'); c.width = PX; c.height = PX;
    c.getContext('2d').drawImage(work, 0, 0);
    return c;
  }
  function paintPhoto(g, S) {
    const u = S / 96;
    const HZ = 58 * u;
    let sky = g.createLinearGradient(0, 0, 0, HZ);
    sky.addColorStop(0, '#0b1030'); sky.addColorStop(0.45, '#3b3f8f'); sky.addColorStop(0.82, '#e2653f'); sky.addColorStop(1, '#ffc178');
    g.fillStyle = sky; g.fillRect(0, 0, S, HZ);
    g.fillStyle = 'rgba(220,228,255,0.85)';
    [[10, 8], [22, 15], [38, 6], [52, 17], [72, 9], [86, 20], [30, 25], [62, 13]].forEach(function (p) {
      g.fillRect(Math.round(p[0] * u), Math.round(p[1] * u), Math.max(1, u), Math.max(1, u));
    });
    const sx = 66 * u, sy = 27 * u;
    const halo = g.createRadialGradient(sx, sy, 0, sx, sy, 24 * u);
    halo.addColorStop(0, 'rgba(255,232,170,0.95)'); halo.addColorStop(0.4, 'rgba(255,180,90,0.35)'); halo.addColorStop(1, 'rgba(255,150,70,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(sx, sy, 24 * u, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff4cf'; g.beginPath(); g.arc(sx, sy, 8.5 * u, 0, Math.PI * 2); g.fill();
    let sea = g.createLinearGradient(0, HZ, 0, S);
    sea.addColorStop(0, '#26406e'); sea.addColorStop(1, '#060a18');
    g.fillStyle = sea; g.fillRect(0, HZ, S, S - HZ);
    const col = g.createLinearGradient(0, HZ, 0, S);
    col.addColorStop(0, 'rgba(255,214,150,0.75)'); col.addColorStop(1, 'rgba(255,160,80,0)');
    g.fillStyle = col; g.fillRect(60 * u, HZ, 13 * u, S - HZ);
    g.fillStyle = '#05070f';
    g.beginPath();
    g.moveTo(0, HZ); g.lineTo(0, 46 * u); g.lineTo(14 * u, 33 * u); g.lineTo(27 * u, 45 * u);
    g.lineTo(40 * u, 38 * u); g.lineTo(52 * u, HZ);
    g.closePath(); g.fill();
    g.fillStyle = '#fff6e2'; g.fillRect(0, HZ - 1 * u, S, Math.max(1, 1.6 * u));
    g.fillStyle = '#e42a3a';
    g.beginPath(); g.moveTo(30 * u, 40 * u); g.lineTo(38 * u, HZ - 1 * u); g.lineTo(22 * u, HZ - 1 * u); g.closePath(); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(29 * u, 40 * u, Math.max(1, 1.4 * u), 17 * u);
  }
  function paintGrid(g, S) {
    const u = S / 96;
    g.fillStyle = '#101a34'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#1d2c55';
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if ((x + y) % 2) g.fillRect(x * 16 * u, y * 16 * u, 16 * u, 16 * u);
    g.strokeStyle = '#2fd0b5'; g.lineWidth = Math.max(1, 1.2 * u);
    for (let i = 1; i < 6; i++) {
      const p = Math.round(i * 16 * u) + 0.5;
      g.beginPath(); g.moveTo(p, 0); g.lineTo(p, S); g.stroke();
      g.beginPath(); g.moveTo(0, p); g.lineTo(S, p); g.stroke();
    }
    g.strokeStyle = '#ffb86c'; g.lineWidth = Math.max(1, 1.6 * u);
    [16, 30, 44].forEach(function (r) { g.beginPath(); g.arc(48 * u, 48 * u, r * u, 0, Math.PI * 2); g.stroke(); });
    g.strokeStyle = '#ff3d7f'; g.lineWidth = Math.max(1.5, 3 * u); g.lineCap = 'round';
    g.beginPath(); g.moveTo(4 * u, 92 * u); g.lineTo(92 * u, 4 * u); g.stroke();
    g.fillStyle = '#ffffff'; g.fillRect(8 * u, 8 * u, 11 * u, 11 * u);
  }
  function paintDetail(g, S) {
    const u = S / 96;
    g.fillStyle = '#0b101c'; g.fillRect(0, 0, S, S);
    const cx = 42 * u, cy = 40 * u;
    g.fillStyle = '#eef2fa';
    for (let i = 0; i < 24; i += 2) {
      g.beginPath(); g.moveTo(cx, cy);
      g.arc(cx, cy, 40 * u, i * Math.PI / 12, (i + 1) * Math.PI / 12); g.closePath(); g.fill();
    }
    g.fillStyle = '#0b101c'; g.fillRect(0, 76 * u, S, S - 76 * u);
    g.fillStyle = '#9fe8ff';
    for (let x = 0; x < 96; x += 2) g.fillRect(Math.round(x * u), 79 * u, Math.max(1, u), 10 * u);
    [[80, 14, '#fff6d0'], [88, 30, '#ff5ea8'], [12, 88, '#8dff9f']].forEach(function (p) {
      g.fillStyle = p[2]; g.beginPath(); g.arc(p[0] * u, p[1] * u, 2.6 * u, 0, Math.PI * 2); g.fill();
    });
    g.fillStyle = '#ff8b3d'; g.fillRect(68 * u, 60 * u, 24 * u, 12 * u);
  }
  function paintPlate(g, S) {
    const u = S / 96;
    const lg = g.createLinearGradient(0, 0, S, S);
    lg.addColorStop(0, '#cfe0f2'); lg.addColorStop(0.4, '#2f6a86'); lg.addColorStop(1, '#04060b');
    g.fillStyle = lg; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = Math.max(1, 1.4 * u);
    g.beginPath(); g.arc(44 * u, 46 * u, 26 * u, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#ffb347'; g.fillRect(10 * u, 10 * u, 12 * u, 12 * u);
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, 68 * u, S, S - 68 * u);
  }
  function paintBars(g, S) {
    const u = S / 96;
    const cols = ['#e6e9ef', '#e8d44d', '#3ec9d8', '#3fb75c', '#c94bb8', '#d94141', '#3a53c4'];
    const w = S / cols.length;
    cols.forEach(function (c, i) { g.fillStyle = c; g.fillRect(i * w, 0, w + 1, 56 * u); });
    const r = g.createLinearGradient(0, 0, S, 0);
    r.addColorStop(0, '#050505'); r.addColorStop(1, '#fbfbfb');
    g.fillStyle = r; g.fillRect(0, 56 * u, S, 20 * u);
    for (let i = 0; i < 8; i++) {
      const v = Math.round(255 * i / 7);
      g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(i * S / 8, 76 * u, S / 8 + 1, 12 * u);
    }
    g.fillStyle = '#0a0a0a'; g.fillRect(0, 88 * u, S, S - 88 * u);
    g.fillStyle = '#ff3d7f'; g.fillRect(6 * u, 90 * u, 26 * u, 4 * u);
  }
  function paintEmblem(g, S) {
    const u = S / 96;
    const bgg = g.createLinearGradient(0, 0, 0, S);
    bgg.addColorStop(0, '#121a2c'); bgg.addColorStop(1, '#080b12');
    g.fillStyle = bgg; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#4ad7c4'; g.lineWidth = Math.max(1.5, 4 * u);
    g.beginPath(); g.arc(46 * u, 44 * u, 32 * u, 0, Math.PI * 2); g.stroke();
    const fill = g.createLinearGradient(0, 20 * u, 0, 70 * u);
    fill.addColorStop(0, '#fff2d8'); fill.addColorStop(1, '#7d5fbe');
    g.fillStyle = fill;
    g.beginPath(); g.moveTo(34 * u, 24 * u); g.lineTo(70 * u, 45 * u); g.lineTo(34 * u, 66 * u); g.closePath(); g.fill();
    g.fillStyle = '#ff8b3d'; g.fillRect(8 * u, 76 * u, 20 * u, 14 * u);
    g.fillStyle = '#e6e9ef'; g.fillRect(68 * u, 78 * u, 20 * u, 5 * u);
  }
  function paintToken(g, S) {
    const u = S / 96;
    g.fillStyle = '#12203a'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#2fd0b5'; g.beginPath(); g.arc(48 * u, 48 * u, 44 * u, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0b1220';
    g.beginPath(); g.moveTo(48 * u, 12 * u); g.lineTo(74 * u, 62 * u); g.lineTo(48 * u, 50 * u); g.lineTo(22 * u, 62 * u); g.closePath(); g.fill();
    g.fillStyle = '#ffb347'; g.fillRect(40 * u, 72 * u, 16 * u, 8 * u);
  }
  function paintMotif(g, S) {
    const u = S / 96;
    g.fillStyle = '#101827'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#f2f5fb';
    g.fillRect(28 * u, 14 * u, 12 * u, 68 * u);
    g.fillRect(28 * u, 14 * u, 42 * u, 12 * u);
    g.fillRect(28 * u, 42 * u, 30 * u, 11 * u);
    g.fillStyle = '#ff3d7f'; g.fillRect(6 * u, 6 * u, 10 * u, 10 * u);
    g.fillStyle = '#ffb347';
    g.beginPath(); g.moveTo(S, S); g.lineTo(S - 22 * u, S); g.lineTo(S, S - 22 * u); g.closePath(); g.fill();
  }
  function paintSplit(g, S) {
    const u = S / 96;
    const sky = g.createLinearGradient(0, 0, 0, S);
    sky.addColorStop(0, '#1b2b4a'); sky.addColorStop(1, '#070a12');
    g.fillStyle = sky; g.fillRect(0, 0, S, S);
    g.fillStyle = '#0e1522'; g.fillRect(0, 70 * u, S, S - 70 * u);
    g.fillStyle = '#ff8f5c';
    g.beginPath(); g.arc(40 * u, 32 * u, 15 * u, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(16 * u, 92 * u); g.quadraticCurveTo(40 * u, 42 * u, 64 * u, 92 * u); g.closePath(); g.fill();
    g.fillStyle = '#ffe0c8'; g.beginPath(); g.arc(36 * u, 28 * u, 5 * u, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3ec9d8'; g.fillRect(76 * u, 46 * u, 14 * u, 44 * u);
  }
  function paintChip(g, S) {
    const u = S / 96;
    g.fillStyle = '#ff2e63'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#08d9d6'; g.beginPath(); g.arc(58 * u, 38 * u, 30 * u, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f7f7f7'; g.fillRect(8 * u, 66 * u, 60 * u, 12 * u);
    g.fillStyle = '#252a34'; g.fillRect(8 * u, 8 * u, 22 * u, 22 * u);
  }
  function paintFacet(g, S) {
    const u = S / 96, n = 4, c = S / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      g.fillStyle = ((x + y) % 2) ? '#1d2a4d' : '#f0e6d2';
      g.fillRect(x * c, y * c, c + 1, c + 1);
    }
    g.strokeStyle = '#ff3d7f'; g.lineWidth = Math.max(1.5, 3.5 * u);
    g.beginPath(); g.moveTo(2 * u, 94 * u); g.lineTo(94 * u, 2 * u); g.stroke();
    g.fillStyle = '#2fd0b5'; g.fillRect(4 * u, 4 * u, 18 * u, 18 * u);
  }
  const SECTION_PHOTO = { color: 'city', other: 'ramp', blur: 'dusk', distort: 'towers', stylize: 'dog', tuff: 'revuelto' };
  Object.setPrototypeOf(SECTION_PHOTO, null);
  const SECTION_ART = {
    color: photoArt(SECTION_PHOTO.color, paintPhoto), other: photoArt(SECTION_PHOTO.other, paintPhoto), text: paintPhoto,
    blur: photoArt(SECTION_PHOTO.blur, paintDetail), distort: photoArt(SECTION_PHOTO.distort, paintGrid), proc: paintPlate,
    stylize: photoArt(SECTION_PHOTO.stylize, paintBars),
    drawing: paintEmblem, move: paintToken, repeat: paintMotif, matte: paintSplit,
    opacity: paintChip, threed: paintFacet,
  };
  const PHOTO_OF = {
    sunpath: ['glow', 'darkglow', 'edgeglow', 'lensflare', 'rays', 'lightleak'],
    bush:    ['filmgrain', 'noise', 'blocknoise', 'bumpmap'],
    shore:   ['saturate', 'hue', 'duotone', 'gradientmap', 'tint',
              'spotcolor'],
    bay:     ['gradientoverlay', 'iridescence', 'vibrance'],
    run:     ['motionblur', 'motionflow', 'sepia'],
    clouds:  ['vignette', 'lightning',
              'hslmixer',
              'bwmixer'],
    figures: ['threshold', 'posterize', 'halation'],
    cat:     ['pixelate', 'mosaic', 'halftone', 'halftonelines',
              'tealorange',
              'colorwheels',
              'cartoon'],
    pair:    ['lumamatte', 'matchgrade', 'levels', 'cutout'],
    dusk:    ['lightglow', 'starglow'],
    towers:  ['softglow', 'clarity'],
    dog:     ['grayscale', 'splittone',
              'squish'],
    ramp:    ['highlightsshadows',
              'tonecurve'],
    huracan:  ['shake', 'pulse', 'handheldshake'],
    mclaren:  ['wiggle', 'drift', 'impactshake', 'rumbleshake'],
    revuelto: ['swing', 'orbit', 'beatshake'],
    tesla:    ['spin', 'hit'],
  };
  const PHOTO_SUBJECT = {};
  Object.keys(PHOTO_OF).forEach(k => PHOTO_OF[k].forEach(t => { PHOTO_SUBJECT[t] = k; }));
  const FILTER_SUBJECT = {
    tealorange: 'bay',     bleach: 'run',     crossproc: 'ramp',   faded: 'city',
    vhs:        'city',    crt:  'towers',    super8:    'bush',   oldfilm: 'dog',
    dreamy:     'shore',   goldenhour: 'sunpath', leak:  'pair',   neonnight: 'dusk',
    comic:      'dog',     poster: 'clouds',  thermal:   'cat',    nightvis: 'figures',
    blackout:   'mclaren', coldsteel: 'tesla',   bloodline: 'revuelto', static: 'huracan',
    nightdrive: 'revuelto', overdrive: 'huracan', ash:     'mclaren',
    whiteout:   'tesla',
    silver:     'pair',    noir:   'figures',  newsprint: 'dog',
    platinum:   'shore',   ink:    'towers',   fog:       'bay',
    poppy:      'bay',     candy:  'shore',    sunbaked:  'city',
    midnight:   'tesla',   ultraviolet: 'towers', matte: 'shore',
    ember:      'bush',    copperplate: 'pair',
    blueprint:  'city',    riso:   'pair',     infrared:  'bush',   xerox: 'ramp',
    acidwash:   'dusk',    moonlight: 'sunpath', lowkey:  'cat',    datamosh: 'revuelto',
    tropic: 'bush',    popsicle: 'pair',    hivis: 'run',    polaroid: 'figures',    kodachrome: 'bay',    technicolor: 'dusk',    halo: 'city',    moonbeam: 'clouds',    arctic: 'clouds',    desert: 'figures',
    handheld: 'run',   xray: 'bay',   pencil: 'towers',   stainedglass: 'sunpath',   watercolour: 'shore',   etching: 'ramp',
    autumn: 'bush',    greencode: 'dusk',    skygrad: 'pair',    solarised: 'city',    ledwall: 'bay',    darkroom: 'mclaren',
    sepia: 'shore',    digicam: 'run',    portra: 'clouds',    cyanotype: 'ramp',
    moody: 'towers',   cyberpunk: 'dog',  tungsten: 'run',     airy: 'dog',     splash: 'clouds',    hdr: 'sunpath',
    steeldrama: 'cat',    cinemaprint: 'clouds',    bluehour: 'figures',    oldmoney: 'bush',    jadenight: 'dusk',    deepespresso: 'pair',
    rainslate: 'towers',    ochredust: 'dog',
    crisp4k: 'mclaren',    stealthdark: 'tesla',    brightcc: 'huracan',    crimsonrage: 'revuelto',    obsidiangold: 'huracan',
    taillight: 'revuelto',    icechrome: 'tesla',    driftviolet: 'mclaren',    voltage: 'tesla',    vamp: 'huracan',    hazeflare: 'revuelto',
    acidvenom: 'huracan',    starchrome: 'mclaren',    irongrit: 'tesla',
    amber200: 'figures',    slide100: 'bay',    tape99: 'dusk',    twenty16: 'shore',    projector16: 'run',    copperneg: 'clouds',
    mint400: 'ramp',    partyflash: 'cat',    sunseventy: 'sunpath',
    rosehaze: 'ramp',    softmist: 'towers',    skybloom: 'figures',
    velvetpress: 'ramp',
    street400: 'run',    stormmono: 'clouds',    oldhollywood: 'cat',
    risoprint: 'dusk',    heatcam: 'run',    bricks: 'bay',    papercut: 'towers',    liquidchrome: 'sunpath',    ridgelines: 'shore',
    animepop: 'sunpath',    cleanpop: 'dog',    clearsky: 'ramp',    warmfeast: 'cat',    clubneon: 'figures',    peachglow: 'dusk',
  };
  Object.setPrototypeOf(FILTER_SUBJECT, null);
  const DETAIL_BOUND = ['sharpen', 'unsharpmask', 'temporaldenoise'];
  function paintMap(g, S) {
    const u = S / 96;
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    [[28, 30, 34, '255,255,255'], [68, 70, 34, '0,0,0'], [70, 24, 26, '255,64,0']].forEach(function (b) {
      const r = g.createRadialGradient(b[0] * u, b[1] * u, 0, b[0] * u, b[1] * u, b[2] * u);
      r.addColorStop(0, 'rgba(' + b[3] + ',1)'); r.addColorStop(1, 'rgba(' + b[3] + ',0)');
      g.fillStyle = r; g.beginPath(); g.arc(b[0] * u, b[1] * u, b[2] * u, 0, Math.PI * 2); g.fill();
    });
  }
  function paintBackdrop(g, S) {
    const lg = g.createLinearGradient(0, 0, S, S);
    lg.addColorStop(0, '#2b3852'); lg.addColorStop(0.55, '#1d2638'); lg.addColorStop(1, '#11161f');
    g.fillStyle = lg; g.fillRect(0, 0, S, S);
    const hl = g.createRadialGradient(S * 0.3, S * 0.22, 0, S * 0.3, S * 0.22, S * 0.7);
    hl.addColorStop(0, 'rgba(120,150,200,0.18)'); hl.addColorStop(1, 'rgba(120,150,200,0)');
    g.fillStyle = hl; g.fillRect(0, 0, S, S);
  }
  function paintMatte(g, S) {
    g.fillStyle = '#000000'; g.fillRect(0, 0, S, S);
    const r = g.createRadialGradient(S * 0.46, S * 0.46, S * 0.12, S * 0.46, S * 0.46, S * 0.42);
    r.addColorStop(0, '#ffffff'); r.addColorStop(0.72, '#ffffff'); r.addColorStop(1, '#000000');
    g.fillStyle = r; g.fillRect(0, 0, S, S);
  }

  function paintKeyshot(g, S) {
    g.fillStyle = '#18c454'; g.fillRect(0, 0, S / 2, S);
    const gr = g.createLinearGradient(S / 2, 0, S, S);
    gr.addColorStop(0, '#8fa3c7'); gr.addColorStop(1, '#26314a');
    g.fillStyle = gr; g.fillRect(S / 2, 0, S / 2, S);
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(S / 2, S / 2, S * 0.18, 0, Math.PI * 2); g.fill();
  }
  let samples = null;
  function mkShape(props) { return FM.makeLayer('shape', Object.assign({ start: 0, duration: 2 }, props)); }
  function mkArt(id, painter, S, x, y) {
    const c = document.createElement('canvas'); c.width = S * R; c.height = S * R;
    painter(c.getContext('2d'), S * R);
    FM.media.set(id, { kind: 'image', el: c, width: S, height: S, duration: 0 });
    FM.media.pin(id);
    const l = FM.makeLayer('image', { x: x, y: y, start: 0, duration: 2 });
    l.id = id;
    return l;
  }
  let _thumbSongRec = null;
  function thumbSong() {
    if (!_thumbSongRec) {
      const sr = 24000, n = sr * 2, d = new Float32Array(n);
      let seed = 12345;
      for (let i = 0; i < n; i++) {
        const t = i / sr, beat = t % 0.5, off = (t + 0.25) % 0.5;
        const kick = 0.9 * Math.exp(-beat * 18) * Math.sin(2 * Math.PI * (55 + 90 * Math.exp(-beat * 30)) * beat);
        seed = (Math.imul(seed, 1103515245) + 12345) | 0;
        const hat = 0.25 * ((seed >>> 8) / 8388608 - 1) * Math.exp(-off * 60);
        const chord = 0.08 * (0.5 - 0.5 * Math.cos(Math.PI * t)) * (Math.sin(2 * Math.PI * 220 * t) + Math.sin(2 * Math.PI * 277.2 * t) + Math.sin(2 * Math.PI * 329.6 * t) + 0.5 * Math.sin(2 * Math.PI * 1760 * t));
        d[i] = kick + hat + chord;
      }
      const buf = { sampleRate: sr, length: n, duration: 2, numberOfChannels: 1, getChannelData: function () { return d; } };
      _thumbSongRec = { kind: 'video', width: 0, height: 0, duration: 2, audioBuffer: buf };
    }
    if (FM.media.get('_fxthumbSong') !== _thumbSongRec) FM.media.set('_fxthumbSong', _thumbSongRec);
    FM.media.pin('_fxthumbSong');
    const l = FM.makeLayer('video', { name: 'beat', start: 0, duration: 2 });
    l.id = '_fxthumbSong'; l.start = 0; l.duration = 2; l.trimStart = 0;
    return l;
  }
  function bg() { return mkArt('_fxthumbBack', paintBackdrop, SIZE, 48, 48); }
  function ensureSamples() {
    if (samples) return;
    const hero = mkShape({ shape: 'ellipse', shapeW: 46, shapeH: 46, fill: '#2fd0b5', x: 44, y: 44 });
    const dot  = mkShape({ shape: 'ellipse', shapeW: 12, shapeH: 12, fill: '#ffb86c', x: 74, y: 28 });
    const txt  = FM.makeLayer('text', { text: 'Abc', fontSize: 40, color: '#e8ecf4', x: 48, y: 48, start: 0, duration: 2 });
    samples = {
      ball:     { layers: [dot, hero, bg()], heroIdx: 1 },
      text:     { layers: [txt, bg()], heroIdx: 0 },
      keyshot:  { layers: [mkArt('_fxthumb', paintKeyshot, SIZE, 48, 48), bg()], heroIdx: 0 },
      backdrop: { layers: [mkShape({ shape: 'rect', shapeW: 54, shapeH: 54, fill: '#2fd0b5', x: 46, y: 44 }), mkArt('_fxthumbPhoto', paintPhoto, SIZE, 48, 48)], heroIdx: 0 },
      detail:   { layers: [mkArt('_fxthumbDetail', paintDetail, SIZE, 48, 48), bg()], heroIdx: 0 },
      bars:     { layers: [mkArt('_fxthumbBars', paintBars, SIZE, 48, 48), bg()], heroIdx: 0 },
    };
  }
  const FLOOR = 9;
  function sampleFor(key) {
    if (samples[key]) return samples[key];
    artFellBack = false;
    const cut = key.indexOf(':');
    if (cut < 0) return samples.ball;
    const form = key.slice(0, cut), cat = key.slice(cut + 1);
    if (form === 'photo' || form === 'photocard') {
      const pa = photoArt(cat, paintPhoto);
      const ps = (form === 'photocard')
        ? { layers: [mkArt('_fxthumbPC_' + cat, pa, 64, 46, 44), bg()], heroIdx: 0 }
        : { layers: [mkArt('_fxthumbPF_' + cat, pa, SIZE, 48, 48), bg()], heroIdx: 0 };
      if (!artFellBack) samples[key] = ps;
      return ps;
    }
    if (form === 'drop') {
      const pa = photoArt(cat, paintPhoto), card = (g, S) => { g.beginPath(); g.roundRect(0, 0, S, S, S * 0.1); g.clip(); pa(g, S); };
      const floor = (g, S) => { const h = S * FLOOR / SIZE; paintBackdrop(g, S); g.fillStyle = '#c9d3e6'; g.fillRect(0, S - h, S, h); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, S - h, S, S / 80); };
      const ds = { layers: [mkArt('_fxthumbDrop_' + cat, card, 54, 48, 30), mkArt('_fxthumbFloor', floor, SIZE, 48, 48)], heroIdx: 0 };
      if (!artFellBack) samples[key] = ds;
      return ds;
    }
    const art = SECTION_ART[cat] || paintPhoto;
    const s = (form === 'card')
      ? { layers: [mkArt('_fxthumbC_' + cat, art, 64, 46, 44), bg()], heroIdx: 0 }
      : { layers: [mkArt('_fxthumbF_' + cat, art, SIZE, 48, 48), bg()], heroIdx: 0 };
    if (!artFellBack) samples[key] = s;
    return s;
  }
  const SUBJECT_BY_CATEGORY = {
    color: 'full', blur: 'full', proc: 'full', stylize: 'full', drawing: 'full', other: 'full',
    distort: 'full',
    opacity: 'card',
    move: 'card', threed: 'card',
    repeat: 'card', matte: 'card', text: 'text',
  };
  const SUBJECT_OF = {
    glow: 'card', softglow: 'card', darkglow: 'card', lightglow: 'card',
    innerglow: 'card', stroke: 'card', dropshadow: 'card', longshadow: 'card',
    radialshadow: 'ball',
    edgeglow: 'ball',
    smoothedges: 'card', roughenedges: 'card', smoothbevel: 'card', roundcorners: 'card', electricedges: 'card',
    particles: 'ball',
    liquidglass: 'card', mattefringe: 'card',
    mattechoker: 'text',
    cartoonwobble: 'text',
    touchup: 'full',
    copybg: 'backdrop', lightwrap: 'backdrop', magnifybg: 'backdrop',
    fillbehind: 'card',
    letterbox: 'full', border: 'full', vignette: 'full', tiltshift: 'full',
    halation: 'card',
    dispersion: 'card',
    framestutter: 'card',
    chromakey: 'keyshot', lumakey: 'keyshot', chromakeypro: 'keyshot',
    spillsuppressor: 'keyshot',
    lumamatte: 'full', compoundblur: 'full', matchgrade: 'full',
    timewarp: 'full',
    rgbsplit: 'card', innerblur: 'card', motionblur: 'card',
    squish: 'drop',
    audiospectrum: 'card',
    titlewarp: 'text',
  };
  DETAIL_BOUND.forEach(t => { SUBJECT_OF[t] = 'detail'; });
  SUBJECT_OF.pixelsort = 'bars';
  function subjectFor(type, reg) {
    if (reg && reg.appliesTo === 'text') return 'text';
    if (type === 'cutout') return 'photo:pair';
    if (reg && reg.appliesTo === 'media') return 'keyshot';
    const want = SUBJECT_OF[type] || SUBJECT_BY_CATEGORY[(reg && reg.category) || ''] || 'full';
    const pk = PHOTO_SUBJECT[type];
    if (pk && want === 'drop') return 'drop:' + pk;
    if (pk && (want === 'full' || want === 'card')) return (want === 'card' ? 'photocard:' : 'photo:') + pk;
    if (want === 'full' || want === 'card') return want + ':' + ((reg && SECTION_ART[reg.category]) ? reg.category : 'color');
    return want;
  }
  function kf01(key) {
    return function (layers, hero) { hero.effects[0].params[key] = { kf: [{ t: 0, v: 0, e: 'linear' }, { t: 1.65, v: 1, e: 'linear' }] }; };
  }
  function tilted16(layers, hero) { hero.transform = Object.assign({}, hero.transform, { rotation: 16 }); }
  const OVERRIDES = {
    motionflow: function (layers, hero) {
      const mv = FM.fxRegistry.makeInstance('orbit');
      if (mv) { mv.params.radius = 15; mv.params.speed = 3; hero.effects.unshift(mv); }
    },
    framestutter: function (layers, hero) {
      const mv = FM.fxRegistry.makeInstance('orbit');
      if (mv) { mv.params.radius = 17; mv.params.speed = 1.4; hero.effects.unshift(mv); }
      hero.effects[hero.effects.length - 1].params.rate = 4;
    },
    temporaldenoise: function (layers, hero) {
      const mv = FM.fxRegistry.makeInstance('orbit');
      if (mv) { mv.params.radius = 14; mv.params.speed = 1.2; hero.effects.unshift(mv); }
      const p = hero.effects[hero.effects.length - 1].params;
      p.strength = 1; p.threshold = 0.5; p.spatial = 6;
    },
    moshbloom: function (layers, hero) {
      const mv = FM.fxRegistry.makeInstance('orbit');
      if (mv) { mv.params.radius = 18; mv.params.speed = 1.6; hero.effects.unshift(mv); }
      const p = hero.effects[hero.effects.length - 1].params;
      p.amount = 1; p.decay = 0; p.block = 24;
    },
    deflicker: function (layers, hero) {
      const ex = FM.fxRegistry.makeInstance('exposure');
      if (ex) {
        const kf = [];
        for (let i = 0; i <= 14; i++) kf.push({ t: i * 0.15, v: (i % 2) ? -0.7 : 0, e: 'linear' });
        ex.params.stops = { kf: kf };
        hero.effects.unshift(ex);
      }
      hero.effects[hero.effects.length - 1].params.smooth = 1;
    },
    timewarp: function (layers, hero) {
      const mv = FM.fxRegistry.makeInstance('orbit');
      if (mv) { mv.params.radius = 16; mv.params.speed = 1.6; hero.effects.unshift(mv); }
      const fx = hero.effects[hero.effects.length - 1];
      fx.params.duration = 1.5; fx.params.loop = 1; fx.params.barwidth = 4;
    },
    timeecho: function (layers, hero) {
      const mv = FM.fxRegistry.makeInstance('orbit');
      if (mv) { mv.params.radius = 16; mv.params.speed = 1.6; hero.effects.unshift(mv); }
      hero.effects[hero.effects.length - 1].params.count = 5;
    },
    copybg: tilted16, magnifybg: tilted16,
    squish: function (layers, hero) {
      hero.transform = Object.assign({}, hero.transform, {
        y: { kf: [[0, 75, 'linear'], [0.2, 78, 'easeOut'], [0.45, 88, 'linear'], [0.68, 88, 'easeIn'], [0.95, 38, 'easeOut'], [1.08, 32, 'easeIn'], [1.5, 72, 'linear'], [1.65, 77, 'linear']].map(k => ({ t: k[0], v: k[1], e: k[2] })) },
      });
      Object.assign(hero.effects[0].params, { walls: 1, inset: FLOOR, firmness: 20, bulge: 60 });
    },
    wipe: kf01('progress'), radialwipe: kf01('progress'), dissolve: kf01('amount'), blockdissolve: kf01('amount'),
    shapewipe: kf01('progress'),
    blinds: kf01('progress'),
    gradientwipe: kf01('progress'),
    colorflash: function (layers, hero) { const p = hero.effects[0].params; p.rate = 1.25; p.duty = 50; p.curve = 0; },
    counter: kf01('progress'), textprogress: kf01('progress'),
    wordhighlight: function (layers, hero) { hero.effects[0].params.unit = 1; },
    odometer: function (layers, hero) { kf01('progress')(layers, hero); const p = hero.effects[0].params; p.digits = 2; p.to = 25; },
    textswell: function (layers, hero) { const p = hero.effects[0].params; p.width = 2; p.amount = 45; p.every = 1.1; p.rest = 0; },
    textflip: function (layers, hero) { const p = hero.effects[0].params; p.secs = 0.6; p.delay = 0.12; p.rest = 0.2; },
    textstack: function (layers, hero) { const p = hero.effects[0].params; p.copies = 1; p.gap = 72; p.line = 1; },
    textpen: function (layers, hero) { hero.effects[0].params.secs = 0.4; }, textmarker: function (layers, hero) { hero.effects[0].params.secs = 0.4; },
    fillbehind: function (layers, hero) { hero.effects[0].params.blur = 9; hero.effects[0].params.zoom = 1.3; },
    drift: function (layers, hero) { hero.effects[0].params.x = 26; hero.effects[0].params.y = 14; },
    orbit: function (layers, hero) { hero.effects[0].params.radius = 14; hero.effects[0].params.speed = 0.7; },
    shake: function (layers, hero) { hero.effects[0].params.amount = 13; },
    hit: function (layers, hero) { hero.effects[0].params.time = 1.4; },
    impactshake: function (layers, hero) { Object.assign(hero.effects[0].params, { strength: 26, length: 1.4, speed: 2, rumble: 0, blur: 0 }); },
    beatshake: function (layers, hero) { Object.assign(hero.effects[0].params, { strength: 22, tempo: 80, length: 0.7, speed: 2, rumble: 0, blur: 0 }); },
    handheldshake: function (layers, hero) { Object.assign(hero.effects[0].params, { amount: 13, speed: 3 }); },
    rumbleshake: function (layers, hero) { Object.assign(hero.effects[0].params, { strength: 18, speed: 4, grow: 0, last: 0 }); },
    wiggle: function (layers, hero) { hero.effects[0].params.amount = 12; },
    mirrortile: function (layers, hero) { hero.effects[0].params.size = 26; },
    rasterextrude: function (layers, hero) { const p = hero.effects[0].params; p.depth = 34; p.darken = 0.9; },
    particles: function (layers, hero) {
      const p = hero.effects[0].params;
      p.speed = 52; p.gravity = 60; p.sizeStart = 7; p.sizeEnd = 2; p.rate = 90; p.lifetime = 1.6;
    },
    wave: function (l, h) { h.effects[0].params.wavelength = 14; h.effects[0].params.amount = 6; },
    ripple: function (l, h) { h.effects[0].params.wavelength = 6; h.effects[0].params.amount = 6; },
    curl: function (l, h) { h.effects[0].params.wavelength = 8; h.effects[0].params.amount = 1; },
    tileshift: function (l, h) { h.effects[0].params.size = 24; },
    tilerotate: function (l, h) { h.effects[0].params.size = 24; },
    turbulentdisplace: function (l, h) { h.effects[0].params.amount = 10; h.effects[0].params.scale = 22; },
    cartoonwobble: function (l, h) { h.effects[0].params.amount = 4; h.effects[0].params.size = 26; },
    fractalridges: function (l, h) { const p = h.effects[0].params; p.scale = 20; p.amount = 0.9; p.sharpness = 1.4; },
    fractalnoise: function (l, h) { h.effects[0].params.scale = 24; },
    glass: function (l, h) { h.effects[0].params.amount = 4; },
    fliplayer: function (l, h) { h.effects[0].params.mode = 1; },
    glowscan: function (l, h) { h.effects[0].params.width = 26; },
    linstreaks: function (l, h) { h.effects[0].params.length = 16; },
    grid: function (l, h) { h.effects[0].params.size = 16; },
    tiles: function (l, h) { const p = h.effects[0].params; p.mode = 1; p.count = 3; p.gap = 4; },
    smoothedges: function (l, h) { h.effects[0].params.radius = 20; },
    smoothbevel: function (l, h) { h.effects[0].params.depth = 17; h.effects[0].params.strength = 2; },
    lumamatte: function (layers, hero) {
      layers.push(mkArt('_fxthumbMatte', paintMatte, SIZE, 48, 48));
      hero.effects[0].params.source = '_fxthumbMatte';
    },
    compoundblur: function (layers, hero) {
      layers.push(mkArt('_fxthumbMatte', paintMatte, SIZE, 48, 48));
      const p = hero.effects[0].params;
      p.source = '_fxthumbMatte'; p.invert = 1; p.radius = 9;
    },
    matchgrade: function (layers, hero) {
      layers.push(mkArt('_fxthumbGrid', paintGrid, SIZE, 48, 48));
      hero.effects[0].params.source = '_fxthumbGrid';
    },
    displacemap: function (layers, hero) {
      layers.push(mkArt('_fxthumbMap', paintMap, SIZE, 48, 48));
      hero.effects[0].params.source = '_fxthumbMap'; hero.effects[0].params.amount = 14;
    },
    polardisplace: function (layers, hero) {
      layers.push(mkArt('_fxthumbMap', paintMap, SIZE, 48, 48));
      hero.effects[0].params.source = '_fxthumbMap'; hero.effects[0].params.radius = 12;
    },
    audiospectrum: function (layers) { layers.push(thumbSong()); },
    solidmatte: function (layers, hero) { hero.effects[0].params.color = '#ff3d7f'; },
    colorbalance: function (layers, hero) { const p = hero.effects[0].params; p.red = -100; p.green = 40; p.blue = 100; p.range = 0; p.preserve = 0; },
    gradientmap: function (l, h) { h.effects[0].params.color = '#07263f'; h.effects[0].params.color2 = '#8df5a0'; },
    mattechoker: function (l, h) { h.effects[0].params.choke = 7; },
    textspacing: function (l, h) { h.effects[0].params.spacing = 9; },
    timecode: function (l, h) { h.effects[0].params.mode = 2; },
    touchup: function (l, h) {
      const p = h.effects[0].params;
      p.x = 26; p.y = 16; p.w = 30; p.h = 32; p.feather = 5;
    },
    halation: function (l, h) { const p = h.effects[0].params; p.threshold = 0.1; p.spread = 20; p.amount = 2; p.tightness = 0.9; p.knee = 1; },
    lightglow: function (l, h) { const p = h.effects[0].params; p.radius = 10; p.threshold = 30; p.amount = 1; },
    softglow: function (l, h) { const p = h.effects[0].params; p.radius = 400; p.threshold = 22; p.amount = 1; },
    bumpmap: function (l, h) { h.effects[0].params.amount = 2.4; },
    levels: function (l, h) { const p = h.effects[0].params; p.inblack = 80; p.inwhite = 185; p.gamma = 1.7; },
    hslbands: function (l, h) { const p = h.effects[0].params; p.sat = 100; p.lum = 34; p.range = 3; },
    tealorange: function (l, h) { h.effects[0].params.amount = 1; },
    crossprocess: function (l, h) { h.effects[0].params.amount = 1; },
    faded: function (l, h) { h.effects[0].params.amount = 1; },
    temperature: function (l, h) { h.effects[0].params.amount = 100; },
    saturate: function (l, h) { h.effects[0].params.amount = 3; },
    contrast: function (l, h) { h.effects[0].params.amount = 2.6; },
    brightness: function (l, h) { h.effects[0].params.amount = 2.1; },
    roughenedges: function (l, h) { const p = h.effects[0].params; p.amount = 20; p.scale = 7; p.border = 5; },
    crosshatch: function (l, h) { h.effects[0].params.spacing = 4; },
    stretchseg: function (l, h) { const p = h.effects[0].params; p.amount = 0.95; p.height = 44; },
    electricedges: function (l, h) { h.effects[0].params.amount = 1; },
    lumakey: function (l, h) { h.effects[0].params.threshold = 0.58; },
    lightwrap: function (l, h) { const p = h.effects[0].params; p.intensity = 2; p.reach = 44; p.radius = 34; },
    starfield: function (l, h) { h.effects[0].params.amount = 1; },
    weather: function (l, h) { const p = h.effects[0].params; p.size = 2; p.amount = 450; },
    radiowaves: function (l, h) { const p = h.effects[0].params; p.speed = 30; p.width = 3; p.rate = 1.2; },
    lensmag: function (l, h) { h.effects[0].params.x = { kf: [{ t: 0, v: 28, e: 'linear' }, { t: 1.65, v: 72, e: 'linear' }] }; },
    circlearray: function (l, h) { h.transform = Object.assign({}, h.transform, { scale: 0.34 }); h.effects[h.effects.length - 1].params.spin = 60; },
    laserbeam: function (l, h) { const p = h.effects[0].params; p.width = 2; p.x1 = 14; p.y1 = 78; p.x2 = 86; p.y2 = 22; p.pulse = 2 / 3; },
    bokeh: function (l, h) { const p = h.effects[0].params; p.sizemin = 8; p.sizemax = 26; p.count = 26; p.drift = 12; },
    asciiart: function (l, h) { h.effects[0].params.cell = 8; },
    ledscreen: function (l, h) { h.effects[0].params.size = 7; },
    filmburn: function (l, h) { h.effects[0].params.amount = { kf: [{ t: 0, v: 14, e: 'linear' }, { t: 1.65, v: 86, e: 'linear' }] }; },
    dustscratch: function (l, h) { const p = h.effects[0].params; p.size = 0.6; p.dust = 45; p.scratches = 100; p.hairs = 0; p.jump = 20; },
    letterpicture: function (l, h) { h.effects[0].params.size = 14; },
    starglint: function (l, h) { const p = h.effects[0].params; p.length = 60; p.stars = 7; p.threshold = 45; },
    floormirror: function (l, h) { const T = h.transform = Object.assign({}, h.transform); T.scale = (+T.scale || 1) * 0.62; T.y -= 18; h.effects[0].params.gap = 1; },
    shatter: function (l, h) { const p = h.effects[0].params; p.pieces = 24; p.break = { kf: [{ t: 0, v: 0, e: 'linear' }, { t: 1.65, v: 70, e: 'linear' }] }; },
    flames: function (l, h) { h.effects[0].params.height = 70; },
    rainglass: function (l, h) { const p = h.effects[0].params; p.size = 0.55; p.drops = 80; p.mist = 40; },
    prism: function (l, h) { const p = h.effects[0].params; p.distance = 26; p.spin = 0.3; },
    printshop: function (l, h) { const p = h.effects[0].params; p.dot = 5; p.misprint = 3; },
    waterlight: function (l, h) { h.effects[0].params.size = 46; },
    contourstrips: function (l, h) { h.effects[0].params.levels = 11; },
    dispersion: function (l, h) { kf01('progress')(l, h); const p = h.effects[0].params; p.distance = 48; p.scale = 3; },
    filmgrain: function (l, h) { const p = h.effects[0].params; p.amount = 100; p.size = 3; p.color = 60; p.shadows = 100; p.highlights = 100; },
    dropshadow: function (l, h) { const p = h.effects[0].params; p.distance = 26; p.softness = 10; },
    dither: function (l, h) { h.effects[0].params.scale = 2; },
    noise: function (l, h) { const p = h.effects[0].params; p.amount = 100; p.size = 2; p.color = 45; },
    posterize: function (l, h) { h.effects[0].params.levels = 3; },
    vibrance: function (l, h) { h.effects[0].params.amount = 2; },
    spotcolor: function (l, h) { h.effects[0].params.tolerance = 0.32; },
    vignette: function (l, h) { const p = h.effects[0].params; p.amount = 1; p.size = 20; },
    bleachbypass: function (l, h) { h.effects[0].params.amount = 1; },
    longshadow: function (l, h) { h.effects[0].params.length = 16; },
    radialshadow: function (l, h) { const p = h.effects[0].params; p.reach = 70; p.x = 82; p.y = 88; },
    autograde: function (layers, hero) {
      const lv = FM.fxRegistry.makeInstance('levels'), wm = FM.fxRegistry.makeInstance('temperature');
      if (wm) { wm.params.amount = 60; hero.effects.unshift(wm); }
      if (lv) { Object.assign(lv.params, { channel: 0, inblack: 0, inwhite: 255, gamma: 1, outblack: 50, outwhite: 185 }); hero.effects.unshift(lv); }
    },
  };
  function sceneFor(type, inst, span, subject) {
    const reg = FM.fxRegistry.get(type);
    const base = sampleFor(subject || subjectFor(type, reg));
    const layers = base.layers.map(l => Object.assign({}, l));
    if (span && span > 2) layers.forEach(l => { l.duration = span + 0.5; });
    const target = layers[base.heroIdx];
    const made = inst || FM.fxRegistry.makeInstance(type);
    target.effects = made ? [made] : [];
    const ov = OVERRIDES[type], own = inst && inst.params;
    if (own) inst.params = Object.assign({}, own);
    if (ov) ov(layers, target);
    if (own) { const demo = inst.params; inst.params = own; (reg && reg.params || []).forEach(p => { if (p.type === 'layer' && !own[p.key] && demo[p.key]) own[p.key] = demo[p.key]; }); }
    const proj = (span && span > 2) ? Object.assign({}, PROJ, { duration: span + 0.5 }) : PROJ;
    return { project: proj, layers: layers };
  }
  const cache = new Map();
  const warned = {};
  let fallbackEntry = null;
  function probeDiffers(scene, base, t) {
    renderFrame(scene, t);
    const d = wctx.getImageData(0, 0, PX, PX).data;
    for (let i = 0; i < base.length; i += 16 * R * R) { if (Math.abs(base[i] - d[i]) > 3) return true; }
    return false;
  }
  function fallback() {
    if (!fallbackEntry) {
      try { renderFrame({ project: PROJ, layers: samples.ball.layers }, 0.2); fallbackEntry = { kind: 'static', frame: snap() }; }
      catch (e) {
        const c = document.createElement('canvas'); c.width = PX; c.height = PX;
        const x = c.getContext('2d'); x.fillStyle = PROJ.background; x.fillRect(0, 0, PX, PX);
        fallbackEntry = { kind: 'static', frame: c };
      }
    }
    return fallbackEntry;
  }
  function generate(type) {
    try {
      const scene = sceneFor(type);
      renderFrame(scene, 0.2);
      const d0 = wctx.getImageData(0, 0, PX, PX).data;
      const still = snap();
      if (!probeDiffers(scene, d0, 0.7) && !probeDiffers(scene, d0, 1.2)) return { kind: 'static', frame: still };
      renderFrame(scene, 0);
      const frames = [];
      for (let i = 0; i < FRAMES; i++) { renderFrame(scene, 0.15 + i * (1.5 / FRAMES)); frames.push(snap()); }
      return { kind: 'anim', frames: frames };
    } catch (e) {
      if (!warned[type]) { warned[type] = 1; console.warn('fx-thumbs: preview failed for "' + type + '"', e); }
      return fallback();
    }
  }
  function stockStep(type) {
    let j = jobs.get(type);
    try {
      if (!j) { j = { scene: sceneFor(type), stage: 0, frames: [], i: 0, shown: 0, still: null, d0: null }; jobs.set(type, j); }
      const t0 = now();
      do {
        if (j.stage === 0) {
          renderFrame(j.scene, 0.2); j.d0 = wctx.getImageData(0, 0, PX, PX).data; j.still = snap(); j.stage = 1;
        } else if (j.stage === 1) {
          if (probeDiffers(j.scene, j.d0, 0.7)) j.stage = 3; else j.stage = 2;
        } else if (j.stage === 2) {
          if (!probeDiffers(j.scene, j.d0, 1.2)) { jobs.delete(type); return { kind: 'static', frame: j.still }; }
          j.stage = 3;
        } else if (j.stage === 3) {
          renderFrame(j.scene, 0); j.stage = 4;
        } else {
          renderFrame(j.scene, 0.15 + j.i * (1.5 / FRAMES)); j.frames.push(snap()); j.i++;
          if (j.i >= FRAMES) { jobs.delete(type); return { kind: 'anim', frames: j.frames }; }
        }
      } while (now() - t0 < sliceMs());
      return null;
    } catch (e) {
      jobs.delete(type);
      if (!warned[type]) { warned[type] = 1; console.warn('fx-thumbs: preview failed for "' + type + '"', e); }
      return fallback();
    }
  }
  function generatePreset(preset) {
    try {
      const span = Math.min(3, Math.max(0.9, preset.dur || 0));
      const inst = FM.effectPresets ? FM.effectPresets.makeInstance(preset, 0) : null;
      if (!inst) return fallback();
      const reg = FM.fxRegistry.get(preset.fx);
      (reg ? reg.params : []).forEach(function (p) {
        if (p.unit !== 'px') return;
        const v = inst.params[p.key];
        if (typeof v === 'number') inst.params[p.key] = v * 0.2;
        else if (v && Array.isArray(v.kf)) v.kf.forEach(function (k) { k.v = (k.v || 0) * 0.2; });
      });
      const scene = sceneFor(preset.fx, inst, span);
      renderFrame(scene, 0);
      const frames = [];
      for (let i = 0; i < FRAMES; i++) { renderFrame(scene, 0.001 + i * (span / FRAMES)); frames.push(snap()); }
      return { kind: 'anim', frames: frames };
    } catch (e) {
      if (!warned['p:' + preset.id]) { warned['p:' + preset.id] = 1; console.warn('fx-thumbs: preset preview failed for "' + preset.id + '"', e); }
      return fallback();
    }
  }
  function tileScaleFor(dpr) { return Math.max(2, Math.min(3, Math.round(dpr || 1))); }
  const TSCALE = tileScaleFor(window.devicePixelRatio);
  const TW = 76 * TSCALE, TH = 58 * TSCALE, MAT = '#0a0d13';
  const SLICE_MS = 8;
  let sliceOverride = null;
  function sliceMs() { return sliceOverride == null ? SLICE_MS : sliceOverride; }

  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function strHash(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36) + '_' + s.length.toString(36);
  }

  let lwork = null, lctx = null;
  function rasterFor(P) {
    const k = Math.min(TW / Math.max(1, P.width || 1), TH / Math.max(1, P.height || 1));
    return { w: Math.max(2, Math.round((P.width || 1) * k)), h: Math.max(2, Math.round((P.height || 1) * k)) };
  }
  function lrender(scene, t, r) {
    if (!lwork) { lwork = document.createElement('canvas'); lctx = null; }
    if (lwork.width !== r.w || lwork.height !== r.h) { lwork.width = r.w; lwork.height = r.h; }
    if (!lctx) lctx = lwork.getContext('2d', { willReadFrequently: true });
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, r.w, r.h);
    const g0 = FM._mfGhost;
    FM._mfGhost = 1;
    try { FM.renderScene(lctx, scene, t); } finally { FM._mfGhost = g0; }
  }
  function lsnap(r) {
    const c = document.createElement('canvas'); c.width = TW; c.height = TH;
    const g = c.getContext('2d');
    g.fillStyle = MAT; g.fillRect(0, 0, TW, TH);
    g.drawImage(lwork, Math.round((TW - r.w) / 2), Math.round((TH - r.h) / 2));
    return c;
  }
  function descendants(id) {
    const out = {}; out[id] = 1;
    for (let pass = 0, grew = true; grew && pass < 32; pass++) {
      grew = false;
      FM.scene.layers.forEach(function (l) { if (l.parent && out[l.parent] && !out[l.id]) { out[l.id] = 1; grew = true; } });
    }
    return out;
  }
  function sceneWith(target, inst) {
    const doc = JSON.parse(JSON.stringify(target, FM.jsonReplacer));
    doc.effects = (doc.effects || []).concat(inst ? [inst] : []);
    return { project: FM.scene.project, layers: FM.scene.layers.map(function (l) { return l.id === target.id ? doc : l; }) };
  }
  function sceneApplied(target, applyFn) {
    const doc = JSON.parse(JSON.stringify(target, FM.jsonReplacer));
    try { applyFn(doc); } catch (e) { return null; }
    return { project: FM.scene.project, layers: FM.scene.layers.map(function (l) { return l.id === target.id ? doc : l; }) };
  }
  function sceneWithout(target) {
    const drop = descendants(target.id);
    return { project: FM.scene.project, layers: FM.scene.layers.filter(function (l) { return !drop[l.id]; }) };
  }
  function windowFor(layer, preset) {
    const st = layer.start || 0, du = Math.max(0, layer.duration || 0), end = st + du;
    const ph = (typeof FM.time === 'number') ? FM.time : st;
    const anchor = (ph >= st && ph < end - 0.01) ? ph : st;
    const span = Math.min(3, Math.max(0.9, (preset && preset.dur) || 0));
    const t1 = Math.min(anchor + span, Math.max(anchor, end - 0.001));
    return { t0: anchor, t1: t1, anchor: anchor, n: (t1 - anchor < 0.15) ? 1 : FRAMES };
  }
  function showsAt(inst, w, layer) {
    const S = FM.fxShakes, jolt = S && inst && S.rows[inst.type] && S.pose(inst.type);
    if (jolt) { let at = w.t0, far = 0; for (let k = 0; k < 40; k++) { const t = w.t0 + (w.t1 - w.t0) * k / 40, q = jolt(inst.params || {}, layer, t, FM.scene), d = q ? Math.hypot(q.x, q.y) : 0; if (d > far + 1e-6) { far = d; at = t; } } return at; }
    const keyed = Object.values((inst && inst.params) || {}).filter(function (p) { return p && Array.isArray(p.kf) && p.kf.length && p.kf.every(function (k) { return typeof k.v === 'number'; }); });
    let best = w.t0, top = 0;
    if (!keyed.length) return best;
    const most = keyed.map(function (p) { return Math.max.apply(null, p.kf.map(function (k) { return Math.abs(k.v); })) || 1; });
    const times = [w.t0, w.t1];
    keyed.forEach(function (p) { p.kf.forEach(function (k) { if (k.t > w.t0 && k.t < w.t1) times.push(k.t); }); });
    times.sort(function (a, b) { return a - b; }).forEach(function (t) {
      const v = keyed.reduce(function (s, p, i) { return s + Math.abs(FM.evalProp(p, t)) / most[i]; }, 0);
      if (v > top + 1e-6) { top = v; best = t; }
    });
    return best;
  }
  let _rev = null;
  function sceneRev() {
    if (_rev != null) return _rev;
    const P = FM.scene.project;
    let s = P.width + 'x' + P.height + ':' + (P.background || '-') + ':' + (P.fps || 0) + ':' + Math.round((FM.time || 0) * 30);
    s += JSON.stringify(FM.scene.layers, FM.jsonReplacerLive || FM.jsonReplacer);
    FM.scene.layers.forEach(function (l) {
      const m = FM.media && FM.media.get(l.id);
      if (!m) return;
      const el = m.el || {};
      s += '|' + l.id + ':' + (m.kind || '') + ':' + (el.readyState || 0) + ':' +
           (el.naturalWidth || el.videoWidth || 0) + ':' + Math.round((el.currentTime || 0) * 1000);
    });
    _rev = strHash(s);
    Promise.resolve().then(function () { _rev = null; });
    return _rev;
  }
  const contribCk = new Map();
  function contributes(layer) {
    const r = rasterFor(FM.scene.project), w = windowFor(layer, null);
    lrender(sceneWith(layer, null), w.anchor, r);
    const on = lctx.getImageData(0, 0, r.w, r.h).data;
    lrender(sceneWithout(layer), w.anchor, r);
    const off = lctx.getImageData(0, 0, r.w, r.h).data;
    for (let i = 0; i < on.length; i++) if (Math.abs(on[i] - off[i]) > 2) return true;
    return false;
  }
  const NOOP_BUDGET_MS = 45;
  let noopCv = null, noopCx = null;
  function sceneWithFxOff(target, idx) {
    const doc = JSON.parse(JSON.stringify(target, FM.jsonReplacer));
    if (doc.effects && doc.effects[idx]) doc.effects[idx].enabled = false;
    return { project: FM.scene.project, layers: FM.scene.layers.map(function (l) { return l.id === target.id ? doc : l; }) };
  }
  function sceneAsIs(target) {
    const doc = JSON.parse(JSON.stringify(target, FM.jsonReplacer));
    return { project: FM.scene.project, layers: FM.scene.layers.map(function (l) { return l.id === target.id ? doc : l; }) };
  }
  const GHOST_GATED = { temporaldenoise: 1, timewarp: 1, framestutter: 1, motionflow: 1, moshbloom: 1, deflicker: 1 };
  const NOOP_SPREAD = [0.618, 0.236, 0.854, 0.472, 0.09, 0.708, 0.326];
  function noopTimes(layer) {
    const s = +layer.start || 0, d = +layer.duration;
    const now = FM.time;
    const out = [];
    const inClip = t => typeof t === 'number' && isFinite(t) && t >= s && t < s + d;
    if (inClip(now)) out.push(now);
    if (isFinite(d) && d > 0) NOOP_SPREAD.forEach(f => { const t = s + d * f; if (inClip(t) && out.indexOf(t) < 0) out.push(t); });
    if (FM.fxNoopMoments) { try { FM.fxNoopMoments(layer).forEach(t => { if (inClip(t) && out.indexOf(t) < 0) out.push(t); }); } catch (e) {} }
    if (!out.length) out.push(typeof now === 'number' && isFinite(now) ? now : s);
    return out;
  }
  function noopAt(layer, idx, t) {
    const P = FM.scene.project;
    const w = Math.max(2, P.width | 0), h = Math.max(2, P.height | 0);
    try {
      if (!noopCv) { noopCv = document.createElement('canvas'); noopCx = null; }
      if (noopCv.width !== w || noopCv.height !== h) { noopCv.width = w; noopCv.height = h; noopCx = null; }
      if (!noopCx) noopCx = noopCv.getContext('2d', { willReadFrequently: true });
      const t0 = performance.now();
      const g0 = FM._mfGhost; FM._mfGhost = 1;
      let on, off;
      try {
        noopCx.setTransform(1, 0, 0, 1, 0, 0); noopCx.clearRect(0, 0, w, h);
        FM.renderScene(noopCx, sceneAsIs(layer), t);
        if (performance.now() - t0 > NOOP_BUDGET_MS) return null;
        on = noopCx.getImageData(0, 0, w, h).data;
        noopCx.setTransform(1, 0, 0, 1, 0, 0); noopCx.clearRect(0, 0, w, h);
        FM.renderScene(noopCx, sceneWithFxOff(layer, idx), t);
        off = noopCx.getImageData(0, 0, w, h).data;
      } finally { FM._mfGhost = g0; }
      const a = new Uint32Array(on.buffer, on.byteOffset, on.length >> 2), b = new Uint32Array(off.buffer, off.byteOffset, off.length >> 2);
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
      for (let i = a.length << 2; i < on.length; i++) if (on[i] !== off[i]) return false;
      return true;
    } catch (e) { return null; }
  }
  function effectDoesNothing(layer, idx, t) {
    if (!layer || !FM.scene || !FM.renderScene) return null;
    const fx = layer.effects && layer.effects[idx];
    if (!fx || fx.enabled === false) return null;
    if (GHOST_GATED[fx.type]) return null;
    if (typeof t === 'number') return noopAt(layer, idx, t);
    const times = noopTimes(layer);
    for (let k = 0; k < times.length; k++) {
      const v = noopAt(layer, idx, times[k]);
      if (v !== true) return v;
    }
    return true;
  }

  function canPreview(layer, fxType) {
    if (!layer || !FM.scene || !FM.renderScene) return false;
    if (fxType && FM.fxRegistry.supportsLayer && !FM.fxRegistry.supportsLayer(fxType, layer)) return false;
    const key = layer.id + '#' + sceneRev();
    if (contribCk.has(key)) return contribCk.get(key);
    let ok = false;
    try { ok = contributes(layer); } catch (e) { ok = false; }
    if (contribCk.size > 32) contribCk.clear();
    contribCk.set(key, ok);
    return ok;
  }
  function syntheticFor(m) {
    if (m.filter) return cache.get('f:' + m.filter) || generateFilter(m.filter);
    return m.preset ? (cache.get('p:' + m.preset.id) || generatePreset(m.preset))
                    : (cache.get(m.fx) || generate(m.fx));
  }
  function filterLayerMeta(id, layer) {
    if (!id || !layer || layer.type === 'shape' || layer.type === 'text') return null;
    if (!FM.filters || !FM.filters.makeInstance || !FM.fxRegistry.fitToLayer) return null;
    const probe = FM.filters.makeInstance(id, layer.start || 0);
    if (!probe || !FM.fxRegistry.fitToLayer(probe, layer)) return null;
    if (!canPreview(layer, null)) return null;
    return { layerId: layer.id, rev: sceneRev(), filter: id, still: true, fx: null,
      apply: function (doc) { const b = FM.filters.makeInstance(id, doc.start || 0), f = b && FM.fxRegistry.fitToLayer(b, doc); if (!f) throw new Error('the filter no longer fits'); doc.effects = (doc.effects || []).concat([f]); } };
  }
  function plainOn(type, layer) { return FM.fxRegistry.forLayer(FM.fxRegistry.makeInstance(type), layer); }
  const jobs = new Map();
  function layerStep(key, m) {
    let j = jobs.get(key);
    if (!j) {
      const layer = FM.scene.layers.find(function (l) { return l.id === m.layerId; });
      if (!layer) return syntheticFor(m);
      const w0 = windowFor(layer, m.preset);
      const w = m.still ? { t0: w0.anchor, t1: w0.anchor, anchor: w0.anchor, n: 1 } : w0;
      let scn = null, peak = w.t0;
      if (m.apply) {
        scn = sceneApplied(layer, m.apply);
        if (!scn) return syntheticFor(m);
      } else {
        let inst = null;
        try {
          inst = m.preset ? (FM.effectPresets ? FM.effectPresets.makeInstance(m.preset, w.anchor) : null)
                          : plainOn(m.fx, layer);
        } catch (e) { inst = null; }
        if (!inst) return syntheticFor(m);
        FM.fxRegistry.hitHere(inst, layer, w.anchor, true); scn = sceneWith(layer, inst);
        if (m.preset || (FM.fxShakes && FM.fxShakes.rows[inst.type])) peak = showsAt(inst, w, layer);
      }
      j = { scene: scn, w: w, r: rasterFor(FM.scene.project), frames: [], i: 0, shown: 0, peak: peak, p: 0 };
      jobs.set(key, j);
    }
    const t0 = now();
    do {
      const at = now();
      try {
        const t = j.i ? j.w.t0 + ((j.i <= j.p ? j.i - 1 : j.i) / j.w.n) * (j.w.t1 - j.w.t0) : j.peak;
        lrender(j.scene, t, j.r);
        const shot = lsnap(j.r); shot._at = t; j.frames.push(shot);
        if (j.i === 0) {
          const c = now() - at; j.w.n = (c <= 4) ? j.w.n : (c <= 20 ? Math.min(j.w.n, 4) : 1);
          j.p = Math.min(j.w.n - 1, Math.round((j.peak - j.w.t0) / Math.max(1e-6, j.w.t1 - j.w.t0) * j.w.n));
        }
      } catch (e) {
        jobs.delete(key);
        if (!warned[key]) { warned[key] = 1; console.warn('fx-thumbs: layer preview failed for "' + key + '"', e); }
        return syntheticFor(m);
      }
      j.i++;
    } while (j.i < j.w.n && now() - t0 < sliceMs());
    if (j.i < j.w.n) return null;
    jobs.delete(key);
    if (j.p) j.frames.splice(j.p, 0, j.frames.shift());
    return j.frames.length > 1 ? { kind: 'anim', frames: j.frames } : { kind: 'static', frame: j.frames[0] };
  }
  const layerKeys = [];
  let layerBytes = 0;
  const LAYER_CACHE_MAX = 10 * 1024 * 1024;
  function bytesOf(e) {
    const f = e.kind === 'anim' ? e.frames[0] : e.frame;
    return (e.kind === 'anim' ? e.frames.length : 1) * (f ? f.width * f.height * 4 : 0);
  }
  function remember(key, entry) {
    const i = layerKeys.indexOf(key);
    if (i >= 0) layerKeys.splice(i, 1); else layerBytes += bytesOf(entry);
    layerKeys.push(key);
    while (layerBytes > LAYER_CACHE_MAX && layerKeys.length > 1) {
      const old = layerKeys.shift();
      const e = cache.get(old);
      if (e) layerBytes -= bytesOf(e);
      cache.delete(old); meta.delete(old);
    }
  }
  function touch(key) { const i = layerKeys.indexOf(key); if (i >= 0) { layerKeys.splice(i, 1); layerKeys.push(key); } }
  const live = new Map();
  let ticker = 0, frameIdx = 0;
  function tick() {
    frameIdx++;
    live.forEach(function (frames, cv) {
      if (!cv.isConnected) { live.delete(cv); return; }
      cv.getContext('2d').drawImage(frames[frameIdx % frames.length], 0, 0);
    });
    if (!live.size) { clearInterval(ticker); ticker = 0; }
  }
  function paint(cv, entry) {
    if (cv._fxPic) return;
    cv._fltBox = entry.box || null;
    const f0 = (entry.kind === 'anim') ? entry.frames[0] : entry.frame;
    if (f0 && (cv.width !== f0.width || cv.height !== f0.height)) { cv.width = f0.width; cv.height = f0.height; }
    if (entry.kind === 'anim') {
      live.set(cv, entry.frames);
      cv.getContext('2d').drawImage(entry.frames[frameIdx % entry.frames.length], 0, 0);
      if (!ticker) ticker = setInterval(tick, TICK_MS);
    } else {
      live.delete(cv);
      cv.getContext('2d').drawImage(entry.frame, 0, 0);
    }
    cv.classList.add('ready');
  }
  const pendingQ = new Map();
  const meta = new Map();
  let queue = [], raf = 0;
  let fltMoved = -1e9, fltCost = 0, fltDone = 0, fltNap = 0, fltSay = null, fltBytes = 0, fltMax = 24 * 1024 * 1024;
  const isLook = function (key) { const m = meta.get(key); return !!m && !m.layerId && !!(m.filter || m.stack); };
  function fltTurn() {
    const cost = fltSay == null ? fltCost : fltSay, moves = 160 - (now() - fltMoved), rest = Math.min(120, cost) - (now() - fltDone); let at = -1, best = Infinity;
    if (moves <= 1 || cost < 34) {
      const W = window.innerWidth, H = window.innerHeight;
      for (let i = 0; i < queue.length && best > 0; i++) if (isLook(queue[i])) (pendingQ.get(queue[i]) || []).forEach(function (cv) {
        const r = cv.isConnected ? cv.getBoundingClientRect() : null, d = r && r.width > 0 ? Math.max(0, r.top - H, -r.bottom, r.left - W, -r.right) : Infinity;
        if (d < best) { best = d; at = i; }
      });
      if (at < 0 && fltEye && document.documentElement.getBoundingClientRect().width > 0) return -1;
    }
    const wait = moves > 0 ? (best > 0 ? moves : rest) : best > 0 && best < Infinity ? rest : 0;
    if (wait > 1) { if (!fltNap) fltNap = setTimeout(function () { fltNap = 0; schedule(); }, wait); return -1; }
    return at < 0 ? queue.findIndex(function (k) { return isLook(k) && onPage(k); }) : at;
  }
  function onPage(key) { const ws = pendingQ.get(key) || []; return !ws.length || ws.some(function (cv) { return cv.isConnected; }); }
  function fltLeft(key, t) {
    const ws = pendingQ.get(key); if (!ws || !ws.length) return false;
    for (let i = ws.length; i--;) if (!ws[i].isConnected && t - ws[i]._fxAt >= 500) ws.splice(i, 1);
    if (!ws.length) pendingQ.delete(key); return !ws.length;
  }
  function turn() {
    let first = -1, other = -1, young = false; const t = now();
    for (let i = 0; i < queue.length; i++) {
      const key = queue[i];
      if (isLook(key) && fltLeft(key, t)) { queue.splice(i--, 1); continue; }
      if (!onPage(key)) {
        const age = Math.min.apply(null, pendingQ.get(key).map(function (cv) { return t - (cv._fxAt || t); }));
        if (age > 5000) { pendingQ.delete(key); jobs.delete(key); queue.splice(i--, 1); } else if (age < 500) young = true;
        continue;
      }
      if (first < 0) first = i;
      if (!isLook(key)) { other = i; break; }
    }
    if (first < 0) { if (young) schedule(); return -1; }
    if (first === other) return first;
    const at = fltTurn(); return at < 0 ? other : at;
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('scroll', function (e) { const t = e.target; if (queue.length && t && t.contains && queue.some(function (k) { return isLook(k) && (pendingQ.get(k) || []).some(function (cv) { return t.contains(cv); }); })) fltMoved = now(); }, { capture: true, passive: true });
    document.addEventListener('pointerdown', function () { if (queue.some(isLook)) fltMoved = now(); }, { capture: true, passive: true });
  }
  function schedule() { if (!raf && queue.length) raf = requestAnimationFrame(pump); }
  function pump() {
    raf = 0;
    const next = turn(); if (next < 0) return;
    if (next) queue.unshift(queue.splice(next, 1)[0]);
    const key = queue[0];
    if (key != null) {
      const m = meta.get(key);
      let entry = cache.get(key);
      const began = now();
      artFellBack = false;
      if (!entry) entry = (m && m.layerId) ? layerStep(key, m)
                        : (m && m.filter) ? generateFilter(m.filter, pendingQ.get(key))
                        : (m && m.stack) ? generateStack(key, m, pendingQ.get(key))
                        : (m && m.preset) ? generatePreset(m.preset)
                        : stockStep(key);
      const provisional = artFellBack;
      if (isLook(key)) { fltDone = now(); fltCost = fltCost ? (2 * fltCost + fltDone - began) / 3 : fltDone - began; }
      if (entry) {
        queue.shift();
        if (!provisional && fltKeep(key, entry)) cache.set(key, entry);
        if (m && m.layerId) remember(key, entry);
        const ws = pendingQ.get(key) || [];
        pendingQ.delete(key);
        ws.forEach(function (cv) { if (cv._fxType === key) paint(cv, entry); });
      } else {
        const j = jobs.get(key);
        const first = j && (j.frames[0] || j.still);
        if (j && first && !j.shown) {
          j.shown = 1;
          (pendingQ.get(key) || []).forEach(function (cv) { if (cv._fxType === key) paint(cv, { kind: 'static', frame: first }); });
        }
      }
    }
    schedule();
  }
  const FLT_UNITS = 4, FLT_PHONE = { w: 130, h: 87 };
  function fltBox(cvs) {
    let b = null;
    (cvs || []).forEach(function (cv) {
      if (cv.isConnected && cv.clientWidth > 8 && cv.clientHeight > 8 && (!b || cv.clientWidth > b.w)) b = { w: cv.clientWidth, h: cv.clientHeight };
    });
    return b || FLT_PHONE;
  }
  function fltPhoto(type) {
    const reg = FM.fxRegistry.get(type), k = PHOTO_SUBJECT[type] || SECTION_PHOTO[(reg && reg.category) || ''] || 'city';
    return /^(huracan|mclaren|revuelto|tesla)$/.test(k) ? 'city' : k;
  }
  function fltDrop(key) { const e = cache.get(key); if (e && e.box) fltBytes -= bytesOf(e); cache.delete(key); }
  function fltKeep(key, e) { if (!e.box) return true; fltDrop(key); const n = bytesOf(e); if (fltBytes + n > fltMax) return false; fltBytes += n; return true; }
  let fltWork = null, fltCtx = null;
  function fltDraw(key, fx, cvs) {
    const b = fltBox(cvs), k = tileScaleFor(window.devicePixelRatio), w = Math.min(800, Math.round(b.w * k)), h = Math.max(1, Math.round(w * b.h / b.w));
    const W = b.w * FLT_UNITS, H = b.h * FLT_UNITS, S = Math.max(w, h), art = document.createElement('canvas'); art.width = w; art.height = h;
    const g = art.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.translate((w - S) / 2, (h - S) / 2); photoArt(key, paintPhoto)(g, S);
    const id = '_fxfilter_' + key, L = FM.makeLayer('image', { x: W / 2, y: H / 2, start: 0, duration: 2 }); L.id = id; L.effects = fx;
    FM.media.set(id, { kind: 'image', el: art, width: W, height: H, duration: 0 });
    try {
      if (!fltWork) { fltWork = document.createElement('canvas'); fltCtx = fltWork.getContext('2d', { willReadFrequently: true }); }
      fltWork.width = w; fltWork.height = h;
      FM.renderScene(fltCtx, { project: Object.assign({}, PROJ, { width: W, height: H }), layers: [L] }, 0.001);
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(fltWork, 0, 0);
      return { kind: 'static', frame: c, box: b, units: W };
    } finally { FM.media.remove(id); }
  }
  const fltEye = typeof ResizeObserver === 'function' ? new ResizeObserver(function (all) { all.forEach(function (x) { if (x.target.isConnected) fltFit(x.target); else fltEye.unobserve(x.target); }); schedule(); }) : null;
  function fltFit(cv) {
    const key = cv._fxType, m = key && meta.get(key), e = key && cache.get(key), b = cv._fltBox, w = cv.clientWidth, h = cv.clientHeight;
    const off = function (b) { return w > b.w * 1.08 || Math.abs(w / h - b.w / b.h) > 0.06; };
    if (!b || !m || !(m.filter || m.stack) || !cv.isConnected || w < 9 || h < 9) return;
    if (off(b)) {
      if (e && e.box && !off(e.box)) { paint(cv, e); return; }
      fltDrop(key); queueFor(key, cv);
      mounted.forEach(function (r) { const o = r.deref(); if (o && o !== cv && o.isConnected && o._fxType === key) queueFor(key, o); });
    }
  }
  function generateFilter(id, cvs) {
    try {
      const box = FM.filters && FM.filters.makeInstance(id);
      if (!box || !box.effects || !box.effects.length) return fallback();
      return fltDraw(FILTER_SUBJECT[id] || fltPhoto(box.effects[0].type), [box], cvs);
    } catch (e) {
      if (!warned['f:' + id]) { warned['f:' + id] = 1; console.warn('fx-thumbs: filter preview failed for "' + id + '"', e); }
      return fallback();
    }
  }
  function generateStack(key, m, cvs) {
    try {
      const fx = typeof m.stack === 'function' ? m.stack() : null;
      if (!Array.isArray(fx) || !fx.length || !fx[0]) return fallback();
      const lead = (Array.isArray(fx[0].effects) && fx[0].effects[0]) || fx[0];
      return fltDraw((m.subject && FILTER_SUBJECT[m.subject]) || fltPhoto(lead.type), fx, cvs);
    } catch (e) {
      if (!warned[key]) { warned[key] = 1; console.warn('fx-thumbs: stack preview failed for "' + key + '"', e); }
      return fallback();
    }
  }
  const mounted = new Set();
  let mountedSweepAt = 256;
  function trackMounted(cv) {
    const ref = cv._fxRef || (cv._fxRef = (typeof WeakRef === 'function') ? new WeakRef(cv) : { deref: function () { return cv; } });
    mounted.add(ref);
    if (mounted.size > mountedSweepAt) {
      mounted.forEach(function (r) { if (!r.deref()) mounted.delete(r); });
      mountedSweepAt = Math.max(256, mounted.size * 2);
    }
  }
  function mountKey(cv, key, m) {
    if (!m && typeof key === 'string' && key.indexOf('aud:') === 0) { mountAudioPic(cv, key.slice(4)); return; }
    if (!FM.renderScene || !FM.fxRegistry || !FM.makeLayer) {
      if (!warned._init) { warned._init = 1; console.warn('fx-thumbs: FM.renderScene/fxRegistry missing'); }
      return;
    }
    if (cv._fxPic) picUnbind(cv);
    if (!m && pic.enabled) {
      const P = pic.byType.get(key);
      if (P && !P.broken && picMount(cv, key, P)) return;
      if (FM.fxRegistry.get(key) && (pic.state === 'idle' || (pic.state === 'failed' && now() - pic.failedAt >= PIC_RETRY_MS))) {
        if (pic.state === 'failed') { pic.state = 'idle'; pic.loadP = null; }
        picLoad();
      }
    }
    preloadArt();
    ensureSamples();
    const w = (m && m.layerId) ? TW : PX, h = (m && m.layerId) ? TH : PX;
    if (cv.width !== w) cv.width = w;
    if (cv.height !== h) cv.height = h;
    cv._fxType = key;
    trackMounted(cv);
    if (m) meta.set(key, m);
    const hit = cache.get(key);
    if (fltEye && m && (m.filter || m.stack) && !m.layerId) fltEye.observe(cv);
    if (hit) { paint(cv, hit); if (m && m.layerId) touch(key); return; }
    queueFor(key, cv);
  }
  function queueFor(key, cv) {
    let ws = pendingQ.get(key);
    if (!ws) { pendingQ.set(key, ws = []); queue.push(key); }
    if (ws.indexOf(cv) < 0) ws.push(cv);
    cv._fxAt = now();
    schedule();
  }
  function layerMeta(layer, fxType, preset) {
    if (!layer || !canPreview(layer, fxType)) return null;
    return { layerId: layer.id, rev: sceneRev(), preset: preset || null, fx: fxType };
  }
  const PIC_ALIAS = { bolts: 'lightning', cube: 'cube3d' };
  function audioPicKey(id) {
    const s = String(id);
    if (FM.fxRegistry && FM.fxRegistry.get(s)) return null;
    const fx = !!(FM.audioFxRegistry && FM.audioFxRegistry.get && FM.audioFxRegistry.get(s));
    const voice = !fx && !/^my-/.test(s) && !!(FM.audioVoices && FM.audioVoices.get && FM.audioVoices.get(s));
    return (fx || voice) ? 'aud:' + s : null;
  }
  const PIC_HELD = {};
  const PIC_KEEP = 64;
  const PIC_RETRY_MS = 2000;
  const pic = { state: 'idle', error: '', base: 'fx-pics/', enabled: true, still: false, loadP: null, gen: 0, failedAt: 0,
    byType: new Map(), unmapped: [], held: [], broken: {}, failedFiles: [], made: 0 };
  const picVis = new Set();
  let picIO = null, picRaf = 0, picT0 = 0, picFrameN = 0, picRot = 0, picMakeQ = [], picMakeRaf = 0, picUse = 0;
  const picWorkStat = { ts: -1, acc: 0, sacc: 0, max: 0, smax: 0, frames: 0 };
  let picStagedMs = 0;
  function picWork(ts, ms, staged) {
    if (ts === picWorkStat.ts) { picWorkStat.acc += ms; picWorkStat.sacc += staged; }
    else { picWorkStat.ts = ts; picWorkStat.acc = ms; picWorkStat.sacc = staged; picWorkStat.frames++; }
    if (picWorkStat.acc > picWorkStat.max) picWorkStat.max = picWorkStat.acc;
    if (picWorkStat.sacc > picWorkStat.smax) picWorkStat.smax = picWorkStat.sacc;
  }

  function picBuildTag() {
    const m = document.querySelector('meta[name="fm-build"]');
    return (m && String(m.getAttribute('content') || '').trim().replace(/^v/, '')) || '0';
  }
  function picManifestKey() {
    const m = document.querySelector('meta[name="fm-pics"]');
    const k = /\?v=(\d{13})$/.exec(m ? String(m.getAttribute('content') || '').trim() : '');
    return k ? k[1] : picBuildTag();
  }
  function picReduced() { try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
  function picStill() { return pic.still || picReduced(); }
  function picScript(src) {
    return new Promise(function (ok, bad) {
      const s = document.createElement('script');
      s.async = false; s.src = src;
      s.onload = function () { ok(); };
      s.onerror = function () { bad(new Error('could not load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function picScripts(srcs, onEach) {
    return Promise.all(srcs.map(function (src, i) {
      return new Promise(function (ok) {
        const s = document.createElement('script');
        s.async = false; s.src = src;
        s.onload = function () { onEach(i, true); ok(); };
        s.onerror = function () { onEach(i, false); ok(); };
        document.head.appendChild(s);
      });
    }));
  }
  function picPatchKit(K) {
    const PH = {};
    K.photo = function (k) { return PH[k]; };
    K.photoCover = function (k, px) {
      const C = document.createElement('canvas'); C.width = C.height = px;
      const x = C.getContext('2d'), im = PH[k];
      if (im) { const s = Math.max(px / im.naturalWidth, px / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s; x.drawImage(im, (px - w) / 2, (px - h) / 2, w, h); }
      x.setTransform(px / 100, 0, 0, px / 100, 0, 0);
      return [C, x];
    };
    K._preload = function () {
      return Promise.all((K.PHOTO_KEYS || []).map(function (k) {
        return new Promise(function (res) {
          const im = new Image();
          im.onload = function () { PH[k] = im; res(); };
          im.onerror = function () { res(); };
          im.src = 'fx-art/' + encodeURIComponent(k) + '.jpg?v=2';
        });
      }));
    };
  }
  function picLoad() {
    if (pic.loadP) return pic.loadP;
    const gen = ++pic.gen, base = pic.base, v = encodeURIComponent(picBuildTag());
    pic.state = 'loading'; pic.error = ''; pic.failedFiles = [];
    let tiles = null;
    const fileOf = new Map();
    pic.loadP = fetch(base + 'manifest.json?v=' + encodeURIComponent(picManifestKey()))
      .then(function (r) { if (!r.ok) throw new Error('manifest: HTTP ' + r.status); return r.json(); })
      .then(async function (man) {
        const files = (man && Array.isArray(man.files) ? man.files : []).filter(function (f) { return /^tiles-[a-z0-9-]+\.js$/.test(String(f)); });
        if (!files.length) throw new Error('the manifest names no tile files');
        const keys = (man && man.v && typeof man.v === 'object') ? man.v : {};
        const key = function (f) { const k = Object.prototype.hasOwnProperty.call(keys, f) ? String(keys[f]) : ''; return /^[0-9a-f]{10}$/.test(k) ? k : v; };
        window.FX_TILES = [];
        await picScript(base + 'kit.js?v=' + key('kit.js'));
        const K = window.FXK;
        if (!K || typeof K.photoCover !== 'function') throw new Error('kit.js did not set up FXK');
        picPatchKit(K);
        let n0 = window.FX_TILES.length;
        await picScripts(files.map(function (f) { return base + f + '?v=' + key(f); }), function (i, ok) {
          if (!ok) { pic.failedFiles.push(files[i]); return; }
          window.FX_TILES.slice(n0).forEach(function (T) { fileOf.set(T, files[i]); });
          n0 = window.FX_TILES.length;
        });
        tiles = window.FX_TILES.slice();
        await K._preload();
      })
      .then(function () {
        if (gen !== pic.gen) return;
        const byId = new Map();
        tiles.forEach(function (T) { if (T && T.id && typeof T.make === 'function') byId.set(String(T.id), T); });
        byId.forEach(function (T, id) {
          if (PIC_HELD[id]) { pic.held.push(id); return; }
          const type = PIC_ALIAS[id] || id;
          const ak = audioPicKey(id);
          if (ak) {
            pic.byType.set(ak, { id: id, type: ak, T: T, file: fileOf.get(T) || '', draw: null, M: null, mctx: null,
              stillT: Number(T.still) || 0, lastT: null, wait: [], queued: false, broken: false, used: 0, building: false, steps: 0 });
            return;
          }
          if (!FM.fxRegistry.get(type)) { pic.unmapped.push(id); return; }
          pic.byType.set(type, { id: id, type: type, T: T, file: fileOf.get(T) || '', draw: null, M: null, mctx: null,
            stillT: Number(T.still) || 0, lastT: null, wait: [], queued: false, broken: false, used: 0, building: false, steps: 0 });
        });
        if (pic.byType.size) { pic.state = 'ready'; picUpgrade(); return; }
        pic.state = 'failed'; pic.failedAt = now();
        pic.error = pic.failedFiles.length ? 'tile files did not load: ' + pic.failedFiles.join(', ') : 'no picture to show';
      })
      .catch(function (e) {
        if (gen !== pic.gen) return;
        pic.state = 'failed'; pic.failedAt = now(); pic.error = String((e && e.message) || e);
      });
    return pic.loadP;
  }
  function picUpgrade() {
    if (!pic.enabled) return;
    mounted.forEach(function (ref) {
      const cv = ref.deref();
      if (!cv || cv._fxPic) return;
      const k = cv._fxType;
      if (!k || meta.has(k)) return;
      const P = pic.byType.get(k);
      if (P && !P.broken) picMount(cv, k, P);
    });
  }
  function picObserve(cv) {
    if (typeof IntersectionObserver !== 'function') { picVis.add(cv); return; }
    if (!picIO) {
      const cb = function (es) {
        es.forEach(function (e) {
          const cv = e.target;
          if (!e.isIntersecting) { picVis.delete(cv); return; }
          picVis.add(cv);
          const P = cv._fxPic ? pic.byType.get(cv._fxPic) : null;
          if (P && !P.broken && !picReady(P)) picQueueMake(P, cv);
          if (P && !P.broken && picReady(P) && picStill() && cv._fxPic.indexOf('aud:') === 0) picShow(cv, P);
        });
        picKick();
      };
      try { picIO = new IntersectionObserver(cb, { root: document, rootMargin: '120px' }); }
      catch (e) { picIO = new IntersectionObserver(cb, { rootMargin: '120px' }); }
    }
    picIO.observe(cv);
  }
  function picUnbind(cv) {
    cv._fxPic = null;
    picVis.delete(cv);
    if (picIO) picIO.unobserve(cv);
  }
  function picMount(cv, type, P) {
    if (P.broken) return false;
    if (cv.width !== PX) cv.width = PX;
    if (cv.height !== PX) cv.height = PX;
    cv._fxType = type; cv._fxPic = type;
    trackMounted(cv);
    live.delete(cv);
    const ws = pendingQ.get(type);
    if (ws) {
      const i = ws.indexOf(cv); if (i >= 0) ws.splice(i, 1);
      if (!ws.length) { pendingQ.delete(type); const qi = queue.indexOf(type); if (qi >= 0) queue.splice(qi, 1); }
    }
    picObserve(cv);
    P.used = ++picUse;
    if (picReady(P)) picShow(cv, P); else picQueueMake(P, cv);
    picKick();
    return true;
  }
  function mountAudioPic(cv, id) {
    if (!cv || !id) return false;
    const key = 'aud:' + id;
    if (cv._fxPic) picUnbind(cv);
    cv._fxType = key;
    trackMounted(cv);
    if (!pic.enabled) return false;
    const P = pic.byType.get(key);
    if (P && P.broken) { cv.classList.remove('ready'); return false; }
    if (P) return picMount(cv, key, P);
    if (pic.state === 'idle' || (pic.state === 'failed' && now() - pic.failedAt >= PIC_RETRY_MS)) {
      if (pic.state === 'failed') { pic.state = 'idle'; pic.loadP = null; }
      picLoad();
    }
    return pic.state !== 'failed' && pic.state !== 'ready';
  }
  function picCopy(cv, P) {
    const g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(P.M, 0, 0, cv.width, cv.height);
    cv.classList.add('ready');
  }
  function picDraw(P, t) {
    try { P.draw(P.mctx, t); P.lastT = t; return true; }
    catch (e) { picBreak(P, e); return false; }
  }
  function picReady(P) { return !!P.draw && !P.building; }
  function picShow(cv, P) {
    if (!picReady(P)) return;
    if (picStill() && P.lastT !== P.stillT && !picDraw(P, P.stillT)) return;
    picCopy(cv, P);
  }
  function picStep(P, ms) {
    P.steps++;
    try { return !!P.draw.step(ms); }
    catch (e) { picBreak(P, e); return false; }
  }
  function picBuilt(P) {
    P.building = false;
    pic.made++;
    picDraw(P, P.stillT);
  }
  function picFinish(P) {
    if (P.building && !P.broken && picStep(P, Infinity)) picBuilt(P);
  }
  function picMake(P) {
    const m0 = now();
    P.staged = false;
    try {
      const M = document.createElement('canvas'); M.width = M.height = PX;
      P.M = M; P.mctx = M.getContext('2d');
      P.draw = P.T.make(PX); P.building = false; P.steps = 0;
      if (typeof P.draw !== 'function') throw new Error('make() returned no draw function');
      P.staged = typeof P.draw.step === 'function';
      if (P.staged) {
        P.building = true;
        if (!picStep(P, 0)) return;
      }
      picBuilt(P);
    } catch (e) { picBreak(P, e); }
    finally { if (P.staged) picStagedMs += now() - m0; }
  }
  function picBreak(P, e) {
    if (P.broken) return;
    P.broken = true;
    if (picReady(P)) pic.made--;
    P.draw = null; P.M = null; P.mctx = null; P.building = false;
    pic.broken[P.id] = String((e && e.message) || e);
    if (!warned['pic:' + P.id]) { warned['pic:' + P.id] = 1; console.warn('fx-thumbs: the picture for "' + P.id + '" failed, showing the live tile', e); }
    mounted.forEach(function (ref) {
      const cv = ref.deref();
      if (cv && cv._fxPic === P.type) { picUnbind(cv); mountKey(cv, P.type, null); }
    });
  }
  function picQueueMake(P, cv) {
    if (P.wait.indexOf(cv) < 0) P.wait.push(cv);
    if (!P.queued) { P.queued = true; picMakeQ.push(P); }
    picMakeAsk();
  }
  let picStepTs = null;
  function picMakeAsk() {
    if (picMakeRaf) return;
    const id = requestAnimationFrame(function picMakeFrame(ts) {
      if (picMakeRaf !== id) return;
      picMakeRaf = 0;
      picMakePump(ts);
    });
    picMakeRaf = id;
  }
  function picMakePump(ts) {
    if (ts === picStepTs) { if (picMakeQ.length) picMakeAsk(); return; }
    const t0 = now(), later = [];
    picStagedMs = 0;
    while (picMakeQ.length) {
      const P = picMakeQ.shift();
      P.queued = false;
      const ws = P.wait; P.wait = [];
      if (!picReady(P) && !ws.some(function (cv) { return cv._fxPic === P.type && picVis.has(cv); })) continue;
      let stepped = !!P.draw && !!P.building && !P.broken;
      if (!P.draw && !P.broken) { picMake(P); stepped = !!P.staged; }
      else if (P.building && !P.broken) {
        const s0 = now();
        if (picStep(P, Math.max(0, sliceMs() - (now() - t0)))) picBuilt(P);
        picStagedMs += now() - s0;
      }
      if (P.building && !P.broken) {
        ws.forEach(function (cv) { if (P.wait.indexOf(cv) < 0) P.wait.push(cv); });
        if (!P.queued) { P.queued = true; later.push(P); }
      } else ws.forEach(function (cv) { if (cv._fxPic === P.type && picReady(P)) picShow(cv, P); });
      if (stepped) picStepTs = ts;
      if (stepped || now() - t0 >= sliceMs()) break;
    }
    if (later.length) picMakeQ = picMakeQ.concat(later);
    if (picMakeQ.length) picMakeAsk();
    picWork(ts, now() - t0, picStagedMs);
    picTrim();
    picKick();
  }
  function picTrim() {
    if (pic.made <= PIC_KEEP) return;
    const onScreen = new Set();
    picVis.forEach(function (cv) { if (cv._fxPic) onScreen.add(cv._fxPic); });
    const old = [];
    pic.byType.forEach(function (P) { if (P.draw && !onScreen.has(P.type) && !P.queued) old.push(P); });
    old.sort(function (a, b) { return a.used - b.used; });
    for (let i = 0; i < old.length && pic.made > PIC_KEEP; i++) {
      const P = old[i];
      if (picReady(P)) pic.made--;
      P.draw = null; P.M = null; P.mctx = null; P.lastT = null; P.building = false;
    }
  }
  function picKick() {
    if (picRaf || !picVis.size || picStill() || document.hidden) return;
    picRaf = requestAnimationFrame(picFrame);
  }
  let picCoveredN = 0;
  function picCovered(cv, ins) {
    for (let a = cv; a.parentNode; a = a.parentNode) {
      for (let v = a.parentNode.lastElementChild; v && v !== a && v.classList.contains('fxb-catview'); v = v.previousElementSibling) {
        let isIn = ins.get(v);
        if (isIn === undefined) ins.set(v, isIn = picCameIn(v));
        if (isIn) return true;
      }
    }
    return false;
  }
  function picCameIn(v) {
    return !v.getAnimations || v.getAnimations().every(function (an) { return an.playState === 'finished'; });
  }
  function picFrame(ts) {
    picRaf = 0;
    if (picStill() || document.hidden) return;
    const w0 = now();
    const groups = new Map(), ins = new Map();
    let covered = 0;
    picVis.forEach(function (cv) {
      if (!cv.isConnected || !cv._fxPic || cv._fxPic !== cv._fxType) { picVis.delete(cv); if (picIO) picIO.unobserve(cv); return; }
      const P = pic.byType.get(cv._fxPic);
      if (!P || P.broken) return;
      if (!picReady(P)) { picQueueMake(P, cv); return; }
      if (picCovered(cv, ins)) { covered++; return; }
      let g = groups.get(P); if (!g) groups.set(P, g = []);
      g.push(cv);
    });
    picCoveredN = covered;
    if (!groups.size) { if (covered) picRaf = requestAnimationFrame(picFrame); return; }
    if (!picT0) picT0 = ts;
    const t = (ts - picT0) / 1000 + 0.001, n = groups.size, stride = n > 24 ? 3 : n > 10 ? 2 : 1;
    picFrameN++;
    const list = []; groups.forEach(function (cvs, P) { list.push([P, cvs]); });
    const t0 = now(), start = picRot % n;
    picRot = 0;
    for (let k = 0; k < n; k++) {
      const j = (start + k) % n, P = list[j][0];
      if ((j + picFrameN) % stride !== 0) continue;
      P.used = ++picUse;
      if (picDraw(P, t)) list[j][1].forEach(function (cv) { picCopy(cv, P); });
      if (now() - t0 >= sliceMs() && k < n - 1) { picRot = j + 1; break; }
    }
    picWork(ts, now() - w0, 0);
    picRaf = requestAnimationFrame(picFrame);
  }
  function picRepaintStill() {
    if (picRaf) { cancelAnimationFrame(picRaf); picRaf = 0; }
    mounted.forEach(function (ref) {
      const cv = ref.deref(); if (!cv || !cv._fxPic) return;
      const P = pic.byType.get(cv._fxPic); if (P && picReady(P)) picShow(cv, P);
    });
  }
  function picStop(over) {
    if (over) {
      let others = false;
      mounted.forEach(function (ref) { const cv = ref.deref(); if (!cv || !cv._fxPic) return; if (over(cv)) { picVis.delete(cv); if (picIO) picIO.unobserve(cv); } else others = true; });
      picMakeQ = picMakeQ.filter(function (P) { P.wait = P.wait.filter(function (cv) { return !over(cv); }); if (!P.wait.length) P.queued = false; return P.queued; });
      if (others) { if (pic.state === 'failed') { pic.state = 'idle'; pic.loadP = null; } return; }
    }
    if (picRaf) { cancelAnimationFrame(picRaf); picRaf = 0; }
    if (picMakeRaf) { cancelAnimationFrame(picMakeRaf); picMakeRaf = 0; }
    picMakeQ.forEach(function (P) { P.queued = false; P.wait = []; });
    picMakeQ = [];
    picVis.clear(); picCoveredN = 0;
    if (picIO) { picIO.disconnect(); picIO = null; }
    if (pic.state === 'failed') { pic.state = 'idle'; pic.loadP = null; }
  }
  function picReset(opts) {
    picStop();
    mounted.forEach(function (ref) { const cv = ref.deref(); if (cv && cv._fxPic) cv._fxPic = null; });
    pic.gen++;
    pic.state = 'idle'; pic.error = ''; pic.loadP = null; pic.made = 0;
    pic.byType = new Map(); pic.unmapped = []; pic.held = []; pic.broken = {}; pic.failedFiles = [];
    if (typeof opts.base === 'string') pic.base = opts.base;
    if (typeof opts.enabled === 'boolean') pic.enabled = opts.enabled;
  }
  function picInfo() {
    const ids = [];
    pic.byType.forEach(function (P) { ids.push({ id: P.id, type: P.type, file: P.file, made: picReady(P), building: !!P.building, steps: P.steps }); });
    return { state: pic.state, error: pic.error, base: pic.base, count: pic.byType.size, ids: ids, unmapped: pic.unmapped.slice(),
      held: pic.held.slice(), heldWhy: Object.assign({}, PIC_HELD), broken: Object.assign({}, pic.broken), failedFiles: pic.failedFiles.slice(),
      made: pic.made, visible: picVis.size, covered: picCoveredN, animating: !!picRaf, still: picStill(), frames: picFrameN };
  }
  function picBench(n) {
    const out = {};
    pic.byType.forEach(function (P) {
      if (P.broken) { out[P.id] = { broken: pic.broken[P.id] }; return; }
      const m0 = now();
      if (!P.draw) picMake(P);
      picFinish(P);
      const mk = now() - m0;
      if (!P.draw) { out[P.id] = { broken: pic.broken[P.id] }; return; }
      const t0 = now();
      for (let i = 0; i < n && P.draw; i++) picDraw(P, 0.37 + i * 0.13);
      out[P.id] = P.draw ? { draw: +((now() - t0) / n).toFixed(2), make: +mk.toFixed(1) } : { broken: pic.broken[P.id] };
    });
    picTrim();
    return out;
  }
  document.addEventListener('visibilitychange', picKick);

  FM.fxThumbs = {
    _override: function (type) { return OVERRIDES[type] || null; },
    photo: photo,
    _effectTile: function (type) { preloadArt(); ensureSamples(); artFellBack = false; const e = generate(type); return { frames: e.frames || [e.frame], drawn: artFellBack, failed: e === fallbackEntry }; },
    effectDoesNothing: function (layer, idx, t) { return effectDoesNothing(layer, idx, t); },
    noopTimes: function (layer) { return noopTimes(layer); },
    _tileScaleFor: function (dpr) { return tileScaleFor(dpr); },
    _tileSize: function () { return { w: TW, h: TH, scale: TSCALE }; },
    _photoKeys: function () { return photoKeys().slice(); },
    _filterSubject: function (id) { return FILTER_SUBJECT[id] || null; },
    _subjectOf: function (type) { return subjectFor(type, FM.fxRegistry.get(type)); },
    mount: function (cv, type) { mountKey(cv, type, null); },
    mountFilter: function (cv, id, layer) {
      if (!id) return;
      const m = layer ? filterLayerMeta(id, layer) : null;
      if (m) mountKey(cv, 'f:' + id + '@' + m.layerId + '#' + m.rev, m);
      else mountKey(cv, 'f:' + id, { filter: id });
    },
    mountStack: function (cv, key, stack, subject) {
      if (!cv || !key || typeof stack !== 'function') return false;
      mountKey(cv, 's:' + key, { stack: stack, subject: subject || null });
      return true;
    },
    _stackTile: function (key, stack, subject) {
      preloadArt(); ensureSamples();
      const e = generateStack('s:' + key, { stack: stack, subject: subject || null });
      return { key: 's:' + key, frame: e && (e.frame || (e.frames && e.frames[0])), fellBack: e === fallbackEntry };
    },
    _lookCost: function (ms) { fltSay = ms == null ? null : ms; },
    _filterTile: function (id, layer) {
      preloadArt(); ensureSamples();
      const m = layer ? filterLayerMeta(id, layer) : null;
      if (!m) { const e = generateFilter(id); return { key: 'f:' + id, onClip: false, frame: e && (e.frame || (e.frames && e.frames[0])), box: e && e.box, units: e && e.units }; }
      const key = 'f:' + id + '@' + m.layerId + '#' + m.rev;
      let e = null;
      for (let i = 0; i < 64 && !e; i++) e = layerStep(key, m);
      return { key: key, onClip: true, frame: e && (e.frame || (e.frames && e.frames[0])), frames: e && e.frames ? e.frames.length : 1 };
    },
    _presetTimes: function (preset, layer) {
      preloadArt(); ensureSamples();
      const key = 'suite:' + preset.id, m = { layerId: layer.id, rev: 0, preset: preset, fx: preset.fx };
      let e = null; jobs.delete(key);
      for (let i = 0; i < 64 && !e; i++) e = layerStep(key, m);
      return (e.frames || [e.frame]).map(function (c) { return c && c._at; });
    },
    mountPreset: function (cv, preset, layer) {
      if (!preset || !preset.id) return;
      const m = layerMeta(layer, preset.fx, preset);
      mountKey(cv, m ? 'p:' + preset.id + '@' + m.layerId + '#' + m.rev : 'p:' + preset.id, m || { preset: preset });
    },
    mountLayerFx: function (cv, type, layer) {
      if (!type) return;
      const m = layerMeta(layer, type, null);
      mountKey(cv, m ? 'd:' + type + '@' + m.layerId + '#' + m.rev : type, m);
    },
    mountApplied: function (cv, key, layer, applyFn) {
      if (!cv || !key || !layer || typeof applyFn !== 'function') return false;
      if (!canPreview(layer, null)) return false;
      mountKey(cv, 'a:' + key + '@' + layer.id + '#' + sceneRev(), { layerId: layer.id, rev: sceneRev(), apply: applyFn, fx: null });
      return true;
    },
    canPreviewLayer: function (layer, fxType) { try { return canPreview(layer, fxType); } catch (e) { return false; } },
    previewScene: function (type, inst) { preloadArt(); ensureSamples(); return sceneFor(type, inst); },
    previewLayerScene: function (layer, preset, fxType) {
      const type = preset ? preset.fx : fxType;
      if (!layerMeta(layer, type, preset)) return null;
      const w = windowFor(layer, preset);
      const inst = preset ? FM.effectPresets.makeInstance(preset, w.anchor) : plainOn(type, layer);
      if (!inst) return null;
      FM.fxRegistry.hitHere(inst, layer, w.anchor, true); const r = rasterFor(FM.scene.project);
      return { scene: sceneWith(layer, inst), plain: sceneWith(layer, null), t0: w.t0, t1: w.t1, anchor: w.anchor, frames: w.n, w: r.w, h: r.h, tw: TW, th: TH };
    },
    remountLive: function () {
      const els = [];
      mounted.forEach(function (ref) {
        const cv = ref.deref();
        if (!cv || !cv.isConnected) { mounted.delete(ref); return; }
        if (cv._fxType) els.push(cv);
      });
      const inflight = [];
      pendingQ.forEach(function (cvs) {
        cvs.forEach(function (cv) { if (cv && cv._fxType) inflight.push(cv); });
      });
      FM.fxThumbs.stopAll();
      cache.clear(); layerKeys.length = 0; layerBytes = 0; fltBytes = 0;
      const seen = new Set();
      els.concat(inflight).forEach(function (cv) {
        if (seen.has(cv)) return;
        seen.add(cv);
        mountKey(cv, cv._fxType, meta.get(cv._fxType) || null);
      });
      return seen.size;
    },
    stats: function () { return { layerEntries: layerKeys.length, layerBytes: layerBytes, cap: LAYER_CACHE_MAX, keys: cache.size, lookBytes: fltBytes, lookCap: fltMax }; },
    _lookMax: function (n) { fltMax = n == null ? 24 * 1024 * 1024 : n; },
    queueState: function () {
      return { queued: queue.length, pending: pendingQ.size, cached: cache.size, jobs: jobs.size, rafArmed: !!raf || !!fltNap, head: queue[0] || null };
    },
    _sliceMs: function (v) { if (v !== undefined) sliceOverride = v; return sliceMs(); },
    _uncache: function (key) { fltDrop(key); jobs.delete(key); },
    stopAll: function (within) {
      const over = function (cv) { return !within || !cv.isConnected || within.contains(cv); };
      queue = queue.filter(function (key) { const ws = (pendingQ.get(key) || []).filter(function (cv) { return !over(cv); }); if (ws.length) { pendingQ.set(key, ws); return true; } pendingQ.delete(key); jobs.delete(key); return false; });
      if (!queue.length) { pendingQ.clear(); jobs.clear(); if (raf) { cancelAnimationFrame(raf); raf = 0; } if (fltNap) { clearTimeout(fltNap); fltNap = 0; } }
      live.forEach(function (frames, cv) { if (over(cv)) live.delete(cv); });
      if (live.size) { picStop(within && over); return; }
      if (ticker) { clearInterval(ticker); ticker = 0; }
      live.clear();
      picStop(within && over);
    },
    _pics: function () { return picInfo(); },
    _picsLoad: function () { return picLoad(); },
    _picsManifestKey: function () { return picManifestKey(); },
    _picTypeOf: function (id) { return PIC_ALIAS[id] || id; },
    _picsStill: function (on) { const was = pic.still; if (on !== undefined) { pic.still = !!on; if (!pic.still) picKick(); else picRepaintStill(); } return was; },
    _picsReset: function (opts) { picReset(opts || {}); },
    _picsEnabled: function (on) { const was = pic.enabled; if (on !== undefined) pic.enabled = !!on; return was; },
    _picsHold: function (id, why) { if (why) PIC_HELD[String(id)] = String(why); else delete PIC_HELD[String(id)]; },
    _picsBench: function (n) { return picBench(n || 20); },
    _picOf: function (type) {
      const P = pic.byType.get(type);
      return P ? { made: picReady(P), building: !!P.building, steps: P.steps, broken: !!P.broken } : null;
    },
    _picsWork: function (reset) {
      const r = { max: +picWorkStat.max.toFixed(2), staged: +picWorkStat.smax.toFixed(2), frames: picWorkStat.frames };
      if (reset) { picWorkStat.ts = -1; picWorkStat.acc = 0; picWorkStat.sacc = 0; picWorkStat.max = 0; picWorkStat.smax = 0; picWorkStat.frames = 0; }
      return r;
    },
    mountAudio: function (cv, id) { return mountAudioPic(cv, id); },
    _picAudioKey: function (id) { return audioPicKey(id); },
    _picDrawNow: function (key, t) {
      const P = pic.byType.get(key);
      if (!P || P.broken) return null;
      if (!P.draw) picMake(P);
      picFinish(P);
      if (!P.draw || !picDraw(P, t == null ? P.stillT : t)) return null;
      return P.M;
    },
  };
})(window.FM);
