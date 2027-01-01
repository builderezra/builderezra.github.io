window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const T = {
    move: { hit: 'amount rumble rest||', shake: 'amount speed twist|amount twist zoom|w', pulse: 'amount speed|amount|w', swing: 'angle speed|angle|', wiggle: 'amount speed|amount|', spin: 'speed||', orbit: 'radius speed|radius|', drift: 'x y|x=0 y=0|',
      squish: 'amount|amount|h', tileshift: 'amount size|amount=0|w', tilerotate: 'angle size|angle=0|w', wrapshift: 'offsetx|offsetx=0 offsety=0|w' },
    glitch: { glitch: 'amount speed|amount|w', rgbsplit: 'amount angle|amount|w', chromaticaberration: 'amount angle|amount|w', vhstape: 'amount|amount|w', crt: 'amount scale|amount|w', scanlines: 'amount softness|amount|w',
      blocknoise: 'amount speed|amount|w', pixelsort: 'length||w', compresscrunch: 'quality blocksize||w', timewarp: 'duration barwidth||w', moshbloom: 'amount|amount|v', framestutter: 'rate||v',
      stretchseg: 'amount softness|amount|w' },
    light: { lightleak: 'amount speed|amount|w', lensflare: 'intensity x|intensity|w', rays: 'intensity spin|intensity|w', starglow: 'amount length|amount|w', lightglow: 'amount radius|amount|w',
      softglow: 'amount radius|amount|w', halation: 'amount spread|amount|w', darkglow: 'amount radius|amount|w', zoomstreaks: 'amount|amount|w', linstreaks: 'length angle|length|w', spinstreaks: 'amount|amount|w',
      lightning: 'intensity count|intensity|w', laserbeam: 'intensity width|intensity|w', electricedges: 'amount speed|amount|w', edgeglow: 'amount radius|amount|w', glowscan: 'width speed||e',
      iridescence: 'amount speed|amount|w', glitter: 'size speed||', flashdark: 'amount speed|amount|w', colorflash: 'amount|amount|w', flicker: 'amount speed|amount|', blink: 'rate||', pulseopacity: 'depth speed|depth|' },
    film: { filmgrain: 'amount speed|amount|w', filmdamage: 'scratches dust||w', grunge: 'amount scale|amount|w', noise: 'amount speed|amount|w', vignette: 'amount size|amount|w', letterbox: 'size|size|w',
      nightvision: 'amount|amount|w' },
    blur: { blur: 'radius|radius|w', zoomblur: 'amount|amount|w', spinblur: 'amount|amount|w', motionblur: 'distance angle|distance|w', lensblur: 'radius|radius|w', tiltshift: 'blur softness||w', boxblur: 'radius|radius|w',
      innerblur: 'radius|radius|w', pixelate: 'size|size|w', mosaic: 'size gap||w', censor: 'strength feather||w', motionflow: 'amount|amount|v', objectblur: 'shutter|shutter|v' },
    bend: { wave: 'amount speed|amount|w', ripple: 'amount speed|amount|w', shockwave: 'radius strength|strength rim|w', twirl: 'amount radius|amount=0|w', bulge: 'amount radius|amount=0|w', fisheye: 'amount radius|amount=0|w',
      bend: 'amount|amount=0|w', squeeze: 'amount|amount=0|w', innerpinch: 'amount radius|amount=0|w', turbulentdisplace: 'amount scale|amount|w', fractalwarp: 'amount scale|amount|w', curl: 'amount speed||w',
      glass: 'amount scale|amount|w', liquidglass: 'amount frost|amount|w', lensdistort: 'k1 zoom||w', lensmag: 'size|size|w', mirror: 'angle||w', kaleidoscope: 'segments phase||w', polarcoords: 'amount|amount|w',
      polardisplace: 'radius angle||w', hextiles: 'size gap||w', tunnel: 'amount radius|amount|w', titlewarp: 'amount speed|amount=0|w', voronoi: 'cells speed||w', displacemap: 'amount|amount=0|w' },
    art: { sketch: 'amount|amount|w', cartoon: 'steps width|mix|w', oilpaint: 'radius||w', halftone: 'size angle|mix|w', halftonelines: 'size angle||w', crosshatch: 'density spacing|density|w', asciiart: 'cell|mix|w',
      emboss: 'amount angle|blend|w', edge: 'amount width|mix|w', contourlines: 'levels thickness||w', contourstrips: 'levels|mix|w', bumpmap: 'amount relief|mix|w', dither: 'levels scale||w' },
    weather: { weather: 'amount speed|opacity|w', clouds: 'amount scale|amount|w', fractalnoise: 'amount scale|amount|w', particles: 'rate speed||w', starfield: 'amount speed|amount|w', bokeh: 'count speed|count|w',
      fractalridges: 'amount scale|amount|w' },
    pattern: { border: 'width inset|opacity|w', speedlines: 'count length||w', radiowaves: 'rate speed||w', grid: 'size thickness|mix|w', dots: 'size opacity|opacity|w', stripes: 'size duty|strength|w', checker: 'size|mix|w',
      hexarray: 'size opacity|opacity|w' },
    pop: { duotone: 'amount|amount|w', gradientmap: 'amount|amount|w', thermal: 'amount|amount|w', popart: 'contrast gap||w', invert: 'amount|amount|w', colorize: 'amount|amount|w', tint: 'amount|amount|w',
      fourcolor: 'amount|amount|w', gradientoverlay: 'amount angle|amount|w', huecycle: 'speed spread|mix|w', hue: 'deg|deg|w', spotcolor: 'tolerance||w', posterize: 'levels|mix|w', threshold: 'level|mix|w',
      solarize: 'threshold|mix|w', palettemap: 'amount|amount|w', spectralmap: 'amount span|amount|w', splittone: 'mix|mix|w', tealorange: 'amount|amount|w', channelremap: 'mix|mix|w' },
    vanish: { dissolve: 'amount soft|amount|r', blockdissolve: 'amount size|amount|r', dispersion: 'distance scale|progress|r' },
    edge: { glow: 'radius strength|radius|e', dropshadow: 'distance angle|distance|e', stroke: 'width softness|width|e', innerglow: 'radius angle|radius|e', longshadow: 'length angle|length|e',
      radialshadow: 'reach opacity|reach|e', roughenedges: 'amount scale|amount|e', smoothedges: 'radius|radius|e', smoothbevel: 'depth strength|depth|e', roundcorners: 'radius||e' },
    words: { textprogress: '|progress=1|r', textrandomizer: 'speed|progress=1|r', wordhighlight: 'padding radius||', textcurve: 'curve|curve=0|', textspacing: 'spacing speed|spacing=0|', textrepeat: 'count||', textreverse: '||',
      texttransform: '||', textpad: 'length||', counter: 'from to|progress=1|r', odometer: 'from to|progress=1|r', timecode: 'speed||', audiospectrum: 'bands gain||' },
    look: { faded: 'amount|amount|h', bleachbypass: 'amount|amount|h', crossprocess: 'amount|amount|h', sepia: 'amount|amount|h', grayscale: 'amount|amount|h', autograde: 'strength|strength|h', brightness: 'amount||h',
      contrast: 'amount||h', exposure: 'stops|mix|h', gamma: 'gamma|mix|h', levels: 'inblack gamma inwhite|mix|h', tonecurve: 'shadows mids highs||h', highlightsshadows: 'highlights shadows|mix|h', saturate: 'amount||h',
      vibrance: 'amount||h', temperature: 'amount|amount=0|h', colorbalance: 'red green blue|mix|h', colorwheels: 'sh_hue||h', hslbands: 'hue sat lum|mix|h', hslmixer: 'hue_red||h', bwmixer: 'reds greens blues||h',
      replacecolor: 'strength softness|strength|h', clarity: 'clarity dehaze|clarity=0|h', sharpen: 'amount radius|amount|h', unsharpmask: 'amount radius|amount|h', softskin: 'amount radius|amount|h',
      deflicker: 'strength|strength|vh', temporaldenoise: 'strength|strength|vh' },
    none: { copybg: '||n', magnifybg: 'zoom||n', compoundblur: 'radius|radius|n', matchgrade: 'amount|amount|n' }
  };
  const FAR = { distort: 'bend', blur: 'blur', color: 'pop', drawing: 'art', move: 'move', opacity: 'light', proc: 'weather', stylize: 'glitch', text: 'words' };
  const WHOLE = { shake: { overscan: 1 } };
  const ROW = {}, ORDER = [];
  Object.keys(T).forEach(sec => Object.keys(T[sec]).forEach(type => {
    const p = T[sec][type].split('|'), m = p[2] || '';
    ORDER.push(type);
    ROW[type] = { type: type, sec: sec, dials: p[0] ? p[0].split(' ') : [], off: p[1] ? p[1].split(' ').map(k => k.split('=')) : [], whole: m.indexOf('w') >= 0, edge: m.indexOf('e') >= 0, video: m.indexOf('v') >= 0, runs: m.indexOf('r') >= 0, hidden: /[hn]/.test(m) };
  }));
  const reg = type => (FM.fxRegistry && FM.fxRegistry.get ? FM.fxRegistry.get(type) : null);
  const rowsOf = type => { const e = reg(type); return (e && e.params) || []; };
  const numeric = p => !!p && typeof p.min === 'number' && typeof p.max === 'number' && p.type !== 'color' && !p.options;
  const X = FM.simpleFx = {
    SECTIONS: Object.keys(T),
    order: () => ORDER.slice(),
    of: type => {
      if (Object.prototype.hasOwnProperty.call(ROW, type)) return ROW[type];
      const e = reg(type); if (!e) return null;
      return { type: type, sec: FAR[e.category] || 'glitch', dials: rowsOf(type).filter(numeric).slice(0, 2).map(p => p.key), off: [], whole: false, edge: false, video: false, runs: !!(FM.fxRegistry.plays && FM.fxRegistry.plays(type)), hidden: !!e.hidden || e.category === 'matte' };
    },
    offers: (type, where, video) => {
      const r = X.of(type); if (!r || r.hidden) return false;
      if (where === 'whole') return r.whole;
      if (r.video && !video) return false;
      return where === 'top' || !r.edge;
    },
    wholeParams: type => WHOLE[type] || {},
    dials: type => {
      const r = X.of(type), all = rowsOf(type); if (!r) return [];
      const c = all.filter(p => p && p.type === 'color' && !p.follows)[0];
      return r.dials.map(k => all.filter(p => p && p.key === k)[0]).filter(Boolean).concat(c ? [c] : []);
    },
    ends: type => {
      const r = X.of(type), all = rowsOf(type); if (!r) return [];
      const out = r.off.map(k => { const p = all.filter(q => q && q.key === k[0])[0]; return p ? { key: k[0], off: k.length > 1 ? +k[1] : p.min } : null; });
      return out.every(Boolean) ? out : [];
    }
  };
})(window.FM);
