window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const CATEGORY_OF = {
    brightness: 'color', contrast: 'color', saturate: 'color', hue: 'color',
    grayscale: 'color', sepia: 'color', invert: 'color', tint: 'color',
    glow: 'color', vignette: 'color', duotone: 'color',
    blur: 'blur',
    rgbsplit: 'distort', pixelate: 'distort', mirror: 'distort',
    posterize: 'proc', threshold: 'proc',
    cutout: 'matte', chromakey: 'matte', lumakey: 'matte',
    gamma: 'color', temperature: 'color',
    solarize: 'stylize', noise: 'proc', scanlines: 'stylize',
    vibrance: 'color', thermal: 'color',
    sharpen: 'blur', dither: 'stylize', halftone: 'drawing',
    wave: 'distort', ripple: 'distort', twirl: 'distort', bulge: 'distort',
    edge: 'drawing', emboss: 'drawing', exposure: 'color', fisheye: 'distort',
    kaleidoscope: 'distort', zoomblur: 'blur', glitch: 'stylize', crt: 'stylize',
    boxblur: 'blur', spinblur: 'blur', gradientmap: 'color', colorize: 'color', checker: 'proc', grid: 'proc',
    mosaic: 'blur', lensblur: 'blur', polarcoords: 'distort', bend: 'distort', glass: 'distort', dots: 'proc',
    lightglow: 'color', longshadow: 'color', halftonelines: 'drawing', clouds: 'proc', rays: 'proc', stripes: 'stylize',
    darkglow: 'color', stroke: 'drawing', smoothedges: 'drawing', blocknoise: 'proc', starfield: 'proc', curl: 'distort',
    filmgrain: 'stylize',
    bumpmap: 'color', edgeglow: 'drawing', contourlines: 'drawing', grunge: 'proc', iridescence: 'color', fractalwarp: 'distort',
    motionblur: 'blur', colorbalance: 'color', highlightsshadows: 'color', tiltshift: 'blur',
    dropshadow: 'stylize', chromaticaberration: 'distort', innerglow: 'drawing', unsharpmask: 'blur', hextiles: 'distort', linstreaks: 'blur',
    blink: 'opacity', flicker: 'opacity', pulseopacity: 'opacity', dissolve: 'opacity', blockdissolve: 'opacity',
    flashdark: 'opacity',
    wipe: 'matte', radialwipe: 'matte', solidmatte: 'matte', mattechoker: 'matte', mattefringe: 'matte',
    gridrepeat: 'repeat', linearrepeat: 'repeat', radialrepeat: 'repeat', mirrortile: 'repeat', scatterarray: 'repeat',
    channelremap: 'color', gradientoverlay: 'color', lensflare: 'proc', roughenedges: 'drawing', hexarray: 'proc',
    electricedges: 'drawing', glowscan: 'drawing', spinstreaks: 'blur', fractalridges: 'proc', smoothbevel: 'drawing',
    zoomstreaks: 'blur', innerblur: 'blur', contourstrips: 'proc', innerpinch: 'distort', crosshatch: 'drawing',
    counter: 'text', textprogress: 'text', textrandomizer: 'text', textspacing: 'text', texttransform: 'text', timecode: 'text',
    textcurve: 'text', textreverse: 'text', textrepeat: 'text', textpad: 'text',
    bleachbypass: 'color', tealorange: 'color', crossprocess: 'color', lightleak: 'color', letterbox: 'stylize', border: 'drawing',
    faded: 'color', nightvision: 'stylize', sketch: 'drawing', roundcorners: 'stylize', liquidglass: 'stylize',
    cube3d: 'threed', box3d: 'threed', cylinder3d: 'threed', sphere3d: 'threed', ellipsoid3d: 'threed',
    torus3d: 'threed', ring3d: 'threed', pyramid3d: 'threed', octahedron3d: 'threed', hexprism3d: 'threed',
    starprism3d: 'threed', starpoly3d: 'threed', heart3d: 'threed', hollowbox3d: 'threed', axiscross3d: 'threed',
    pagecurl: 'threed', fliplayer: 'threed', rasterextrude: 'threed',
    wiggle: 'move', shake: 'move', swing: 'move', spin: 'move', pulse: 'move', drift: 'move', orbit: 'move',
    squeeze: 'distort', tiles: 'repeat',
    motionflow: 'blur',
    objectblur: 'blur',
    copybg: 'stylize',
    magnifybg: 'stylize',
    fillbehind: 'blur',
    softglow: 'color', replacecolor: 'color', spotcolor: 'color', fourcolor: 'color', spectralmap: 'color',
    radialshadow: 'color', voronoi: 'proc', tunnel: 'distort',
    touchup: 'matte',
    turbulentdisplace: 'distort', stretchseg: 'distort', tileshift: 'distort', tilerotate: 'distort', wrapshift: 'distort',
    palettemap: 'color', lightning: 'proc',
    displacemap: 'distort', polardisplace: 'distort',
    particles: 'proc',
    levels: 'color', halation: 'color',
    framestutter: 'stylize', shockwave: 'distort',
    speedlines: 'proc', hslbands: 'color',
    timewarp: 'stylize', chromakeypro: 'matte',
    lightwrap: 'matte',
    dispersion: 'opacity', vhstape: 'stylize',
    compresscrunch: 'stylize', temporaldenoise: 'blur',
    lensdistort: 'distort', pixelsort: 'stylize', lumamatte: 'matte', compoundblur: 'blur', matchgrade: 'color',
    squish: 'distort',
    weather: 'proc',
    huecycle: 'color', softskin: 'blur', oilpaint: 'stylize', glitter: 'stylize', censor: 'blur', popart: 'color',
    timeecho: 'repeat', starglow: 'color',
    colorwheels: 'color', tonecurve: 'color', hslmixer: 'color',
    colorflash: 'opacity', shapewipe: 'matte',
    filmdamage: 'stylize',
    wordhighlight: 'text',
    odometer: 'text',
    textcolors: 'text', textswell: 'text', textflip: 'text', textmarker: 'text', textpen: 'text', textstack: 'text', textransom: 'text',
    audiospectrum: 'proc',
    clarity: 'color',
    bwmixer: 'color',
    cartoon: 'stylize',
    blinds: 'matte',
    radiowaves: 'proc',
    lensmag: 'distort',
    circlearray: 'repeat',
    moshbloom: 'stylize',
    splittone: 'color',
    gradientwipe: 'matte',
    fractalnoise: 'proc',
    deflicker: 'blur',
    quality: 'blur',
    relight: 'color',
    laserbeam: 'proc',
    titlewarp: 'distort',
    spillsuppressor: 'matte',
    autograde: 'color',
    bokeh: 'proc',
    asciiart: 'stylize',
    filter: 'stylize',
    ownriso: 'stylize', ownthermal: 'stylize', ownchrome: 'stylize', ownlines: 'stylize', ownpaper: 'stylize', ownbricks: 'stylize',
    hit: 'move',
    cartoonwobble: 'distort',
    rumbleshake: 'move', handheldshake: 'move', beatshake: 'move', impactshake: 'move',
    ledscreen: 'stylize', filmburn: 'color', dustscratch: 'stylize', letterpicture: 'stylize',
    starglint: 'color', floormirror: 'stylize', shatter: 'opacity', flames: 'drawing',
    rainglass: 'distort', prism: 'distort', printshop: 'drawing', waterlight: 'color',
  };
  const CATEGORY_LABELS = {
    color: 'Colouring',
    blur: 'Blur',
    distort: 'Warping',
    proc: 'Generative',
    matte: 'Keying',
    drawing: 'Lines / Edges',
    move: 'Shakes / Movement',
    repeat: 'Repetition',
    stylize: 'Stylise',
    threed: '3D',
    opacity: 'Fades / Flashes',
    text: 'Text',
  };
  const CATEGORY_ORDER = ['color', 'matte', 'blur', 'stylize', 'drawing', 'distort', 'move', 'repeat', 'proc', 'threed', 'text', 'opacity'];
  const MEDIA_ONLY = { cutout: 1, chromakey: 1, lumakey: 1 };
  const TEXT_ONLY = { counter: 1, textprogress: 1, textrandomizer: 1, textspacing: 1, texttransform: 1, timecode: 1,
                      textcurve: 1, textreverse: 1, textrepeat: 1, textpad: 1, wordhighlight: 1, odometer: 1,
                        textcolors: 1, textswell: 1, textflip: 1, textmarker: 1, textpen: 1, textstack: 1, textransom: 1 };
  const ADJ_OK = {
    blur: 1, brightness: 1, contrast: 1, saturate: 1, hue: 1, grayscale: 1, sepia: 1, invert: 1, glow: 1,
    posterize: 1, tint: 1, threshold: 1, duotone: 1, rgbsplit: 1, pixelate: 1, levels: 1,
    exposure: 1, gamma: 1, temperature: 1, vibrance: 1, colorbalance: 1, highlightsshadows: 1, hslbands: 1, channelremap: 1,
    bleachbypass: 1, tealorange: 1, crossprocess: 1, faded: 1, gradientmap: 1, colorize: 1, thermal: 1, spectralmap: 1,
    palettemap: 1, replacecolor: 1, spotcolor: 1, solarize: 1,
    colorwheels: 1, tonecurve: 1, hslmixer: 1,
    clarity: 1,
    bwmixer: 1,
    splittone: 1,
    spillsuppressor: 1,
    autograde: 1,
  };
  Object.defineProperty(FM, 'FX_FEATURED', { configurable: true, enumerable: true, get: function () {
    return Object.keys(CATEGORY_OF).reverse().filter(function (k) {
      var r = REG[k];
      if (!r || r.hidden) return false;
      if (MEDIA_ONLY[k] || TEXT_ONLY[k]) return false;
      if (r.appliesTo && r.appliesTo !== 'all') return false;
      if (FM.filters && FM.filters.get && FM.filters.get(k)) return false;
      return true;
    }).slice(0, 12).concat(FM._fxFeaturedPlant || []);
  } });
  function normOptions(opts) {
    return (opts || []).map(function (o, i) { return Array.isArray(o) ? o : [i, o]; });
  }
  function paramsOf(def) {
    const out = [];
    if (Array.isArray(def.params)) {
      def.params.forEach(function (pp) {
        if (pp.words) out.push({ key: pp.key, label: pp.label, type: 'words', default: pp.def, faces: !!pp.faces, keyframable: false });
        else if (pp.layerPick) out.push({ key: pp.key, label: pp.label, type: 'layer', default: '', keyframable: false, selfLabel: pp.selfLabel || 'None' });
        else if (pp.toggle) out.push({ key: pp.key, label: pp.label, type: 'toggle', default: pp.def, legacy: pp.legacy, note: pp.note || '', keyframable: false });
        else if (pp.swatch) { const sw = { key: pp.key, label: pp.label, type: 'color', default: pp.def || '#ffffff', keyframable: true, follows: pp.follows || '' }; if (pp.legacy !== undefined) sw.legacy = pp.legacy; if (pp.overriddenBy) { sw.overriddenBy = pp.overriddenBy; sw.liveWhen = pp.liveWhen; } if (pp.showWhen) sw.showWhen = pp.showWhen; out.push(sw); }
        else if (pp.options) out.push({ key: pp.key, label: pp.label, type: 'segment', options: normOptions(pp.options), default: pp.def, legacy: pp.legacy, keyframable: false, overriddenBy: pp.overriddenBy || '', liveWhen: pp.liveWhen, liveAbove: pp.liveAbove, note: pp.note || '', showWhen: pp.showWhen, sets: pp.sets });
        else out.push({ key: pp.key, label: pp.label, type: 'range', min: pp.min, max: pp.max, past: pp.past, step: pp.step, default: pp.def, legacy: pp.legacy, plain: pp.plain, unit: pp.unit || '', keyframable: true, overriddenBy: pp.overriddenBy || '', liveWhen: pp.liveWhen, liveAbove: pp.liveAbove, q: pp.q, needs: pp.needs || '', note: pp.note || '', follows: pp.follows || '', alsoGate: pp.alsoGate, liveAlso: pp.liveAlso, liveAlsoText: pp.liveAlsoText, adjNo: pp.adjNo ? 1 : 0, showWhen: pp.showWhen, retired: pp.retired, followScale: pp.followScale });
        if (pp.ovrText && out.length && out[out.length - 1].key === pp.key) out[out.length - 1].ovrText = pp.ovrText;
        if (pp.percent && out.length && out[out.length - 1].key === pp.key) out[out.length - 1].percent = true;
      });
    } else if (def.options) {
      out.push({ key: def.param, label: def.label, type: 'segment', options: normOptions(def.options), default: def.def, legacy: def.legacy, keyframable: false });
    } else if (def.param) {
      out.push({ key: def.param, label: def.label, type: 'range', min: def.min, max: def.max, step: def.step, default: def.def, unit: def.unit || '', keyframable: true });
      if (def.percent) out[out.length - 1].percent = true;
    }
    if (def.layer) {
      const lp = { key: 'source', label: def.layerLabel || 'Source', type: 'layer', default: '', keyframable: false, selfLabel: def.layerSelf };
      if (def.layerAudio) lp.audio = true;
      out.unshift(lp);
    }
    if (def.color) { const c1 = { key: 'color',  label: def.colorLabel  || 'Colour',   type: 'color', default: def.defColor  || '#ffffff', keyframable: true }; if (def.legacyColor !== undefined) c1.legacy = def.legacyColor; if (def.colorGate) { c1.overriddenBy = def.colorGate.by; c1.liveWhen = def.colorGate.when; if (def.colorGate.deadAt !== undefined) { c1.deadAt = def.colorGate.deadAt; c1.deadAtText = def.colorGate.deadAtText; } } out.push(c1); }
    if (def.color2) {
      const c2 = { key: 'color2', label: def.color2Label || 'Colour 2', type: 'color', default: def.defColor2 || '#ffffff', keyframable: true, follows: def.color2Follows || '', followMix: def.color2FollowMix || 0 };
      if (def.legacyColor2 !== undefined) c2.legacy = def.legacyColor2;
      if (def.color2Gate) { c2.overriddenBy = def.color2Gate.by; c2.liveWhen = def.color2Gate.when; if (def.color2Gate.deadAt !== undefined) { c2.deadAt = def.color2Gate.deadAt; c2.deadAtText = def.color2Gate.deadAtText; } }
      out.push(c2);
    }
    if (def.color3) {
      const c3 = { key: 'color3', label: def.color3Label || 'Colour 3', type: 'color', default: def.defColor3 || '#ffffff', keyframable: true };
      if (def.legacyColor3 !== undefined) c3.legacy = def.legacyColor3;
      if (def.color3Gate) { c3.overriddenBy = def.color3Gate.by; c3.liveWhen = def.color3Gate.when; if (def.color3Gate.also) c3.alsoGate = def.color3Gate.also; }
      const at = def.color3After ? out.findIndex(q => q.key === def.color3After) : -1;
      if (at >= 0) out.splice(at + 1, 0, c3); else out.push(c3);
    }
    if (def.color4) {
      const c4 = { key: 'color4', label: def.color4Label || 'Colour 4', type: 'color', default: def.defColor4 || '#ffffff', keyframable: true };
      if (def.legacyColor4 !== undefined) c4.legacy = def.legacyColor4;
      if (def.color4Gate) { c4.overriddenBy = def.color4Gate.by; c4.liveWhen = def.color4Gate.when; if (def.color4Gate.also) c4.alsoGate = def.color4Gate.also; }
      out.push(c4);
    }
    return out;
  }
  const DESCRIPTIONS = {
    blur: 'Softens everything evenly, like a lens out of focus.',
      boxblur: 'A cheaper, squarer blur: faster than Gaussian, slightly boxy up close. Mix it with the sharp picture, or lay it over as a glow or a soft focus.',
      sharpen: 'Hardens edges to bring detail back. Push it far and edges start to halo. Keep just the dark side of each, or hold them back altogether.',
    zoomblur: 'Streaks outward from a centre point, like a fast zoom during the shot.',
    spinblur: 'Streaks in a circle around a centre point: motion from a spin.',
    lensblur: 'Defocus with real lens character: turn up Highlight bloom and bright points swell into discs of the aperture shape you pick.',
    tiltshift: 'Keeps one band sharp and blurs away from it, the miniature-model look.',
    brightness: 'Lifts or drops the whole image evenly.',
    contrast: 'Pushes lights lighter and darks darker, or flattens them together.',
    saturate: 'Strengthens or drains colour without touching brightness.',
      vibrance: 'Boosts the muted colours and leaves already-vivid ones alone, kinder to skin than Saturation. Or boost every colour, or the rich ones most, and hold the shadows back.',
    hue: 'Rotates every colour around the wheel.',
    grayscale: 'Removes colour entirely.',
    sepia: 'Warm monochrome: the old-photograph tone.',
    invert: 'Flips every colour to its opposite, like a film negative.',
      gamma: 'Reshapes the midtones without moving black or white, over the whole picture or just its darks, mids or lights, mixed over it, faces kept as they are and every colour its own richness if you like.',
      exposure: 'Brightness in stops, the way a camera meters it, over the whole picture or just its darks, mids or lights, mixed over it, faces kept as they are and every colour its own hue if you like.',
      temperature: 'Warms toward orange or cools toward blue, keeping faces their own colour if you like, mixed over the picture.',
      tint: 'Washes the whole clip toward one colour, faces kept their own colour if you like.',
      colorize: 'Replaces the image colour with a single hue, keeping its light and shade, as rich or as muted, as light or as dark as you like, faces kept their own colour or only the darks, mids or lights tinted.',
      duotone: 'Maps darks to one colour and lights to another. Protect skin keeps faces their own colour; Affects lays the two colours on only the darks, mids or lights.',
      gradientmap: 'Remaps brightness onto a gradient: darks take one end, lights the other. Protect skin keeps faces their own colour; Affects maps only the darks, mids or lights.',
    glow: 'Blooms the bright areas into a soft halo.',
    softglow: 'A gentler bloom that lifts highlights without washing the picture out.',
    vignette: 'Darkens the edges to pull the eye to the middle.',
    filmgrain: 'Adds film grain. Controls how coarse it is and whether it sits in the shadows, the highlights, or both.',
    noise: 'Random speckle over the whole frame.',
    scanlines: 'Horizontal lines across the picture, like an old CRT.',
      crt: 'The whole old-television look: scanlines, curvature and a shadow mask, and the dark roll bar a TV shows when it is filmed.',
    glitch: 'Tears the image into displaced bands and broken blocks, digital-fault style.',
    rgbsplit: 'Separates the red, green and blue channels so they sit slightly apart.',
    chromaticaberration: 'Colour fringing toward the edges, the way a real lens misfocuses each colour.',
    pixelate: 'Averages the image into blocks.',
      posterize: 'Cuts the colours down to a few flat steps, hard or rolling softly into each other, and the hue alone if you like.',
      threshold: 'Hard two-tone: everything is black or white on either side of a cut, or each colour cut on its own, one side kept as the picture, mixed over it.',
    dither: 'Reduces to few colours but scatters the error, so it reads as more shades than it has.',
    halftone: 'Rebuilds the image out of dots, like newsprint.',
    edge: 'Keeps only the edges and drops the fill.',
    emboss: 'Lights the image from one side so it reads as raised.',
    stroke: 'Draws an outline around the layer\u2019s own shape.',
    dropshadow: 'Casts a shadow behind the layer.',
    innerglow: 'Glows inward from the layer\u2019s edges.',
      roundcorners: 'Rounds the layer\u2019s corners with one continuous curve, not a plain arc, or rounds, cuts or scoops just the corners you pick.',
    liquidglass: 'A glass panel over the layer: refraction, a lit rim and a soft specular.',
    letterbox: 'Adds cinematic bars across the layer, cropping it to a wider ratio.',
    border: 'Draws a frame around the edge of the layer.',
    cutout: 'Keeps the people in the picture and takes out what is round them, or the other way round.',
    chromakey: 'Removes a colour: the green-screen key.',
    lumakey: 'Removes by brightness instead of colour.',
    mirror: 'Reflects one half of the frame onto the other.',
    kaleidoscope: 'Repeats a wedge of the image around a centre.',
    wave: 'Ripples the image along a sine wave.',
    ripple: 'Rings spreading from a centre, like a drop in water.',
    twirl: 'Spirals the image around a centre point.',
    bulge: 'Pushes the middle out or sucks it in.',
    fisheye: 'Barrel distortion, like a very wide lens.',
    particles: 'Emits particles from the layer, deterministic, so the same time always gives the same frame.',
    shake: 'Handheld camera shake, with optional zoom and twist.',
    hit: 'The clip slams in from the side, smeared, and rumbles on for a moment.',
    wiggle: 'Drifts the layer around on smooth random noise.',
      tiles: 'Repeats the clip across the frame. Extend keeps it full size and fills outward: all round, sideways or up and down, the copies fading away if you like; Grid shrinks it into an n\u00d7n block.',
    lightleak: 'A wash of light across the frame, like a leak onto film.',
      tealorange: 'The blockbuster grade: shadows toward teal, skin toward orange, on the darks, mids or lights alone if you like, mixed over the picture.',
      bleachbypass: 'High-contrast, low-saturation: the bleach-bypass film process, its silver tinted any colour, faces kept warm if you like.',
      crossprocess: 'The colour shifts of developing film in the wrong chemistry, with faces held back from it and the brightness kept if you like.',
    nightvision: 'Green phosphor, grain and a soft vignette.',
    sketch: 'Redraws the image as pencil lines.',
    copybg: 'Copies the layers underneath into this one, so it can be distorted or masked as a unit.',
    magnifybg: 'Backdrop Clone through a lens: the layer fills with the scene below it, blown up around its own centre.',
    fillbehind: 'Fills the empty frame around the layer with a blurred, blown-up copy of the layer itself, the way a portrait clip is padded out to landscape. Does nothing if the layer already covers the canvas.',
      thermal: 'Maps brightness onto a heat palette: darks go cold, highlights go white-hot. Lay it over the picture as a blend, or set the colours flowing.',
    lightglow: 'Blooms only the areas brighter than the threshold, so highlights glow and the rest stays put.',
    darkglow: 'The inverse bloom: the DARK areas spread instead, which sinks a shot rather than lifting it.',
    longshadow: 'Throws a long flat shadow off the layer in any direction, the way flat-design posters do.',
      radialshadow: 'Casts a shadow away from a light you place, so it stretches further the further it falls, fading as it goes or solid to its end, behind the layer or on its own.',
      bumpmap: 'Shades the picture as though its own brightness were height: flat art picks up relief, lit in any colour, matt or glossy.',
    iridescence: 'An oil-slick sheen that shimmers across the picture. Motion sets how much it moves, Blur how soft it is.',
      colorbalance: 'Adds or removes each of red, green and blue separately (the direct way to kill a colour cast), keeping faces their own colour if you like, mixed over the picture.',
      highlightsshadows: 'Recovers blown highlights and lifts crushed shadows without touching the midtones, keeping faces as they are if you like, mixed over the picture.',
      gradientoverlay: 'Lays a colour gradient over the layer at any angle, or a round or conic one about any point.',
      faded: 'Lifts the blacks and drains the colour (the washed-out look of old film left in the sun), over the whole picture or just its darks, mids or lights, mixed over it, faces kept their own colour if you like.',
      replacecolor: 'Finds one colour and swaps it for another, all the way or part way, leaving everything else alone. Show selection shows what it has caught.',
      spotcolor: 'Keeps ONE colour and drains the rest to grey: the red-coat-in-a-black-and-white-film shot. Protect skin keeps faces their own colour; Show selection shows what it keeps.',
    fourcolor: 'Blends four colours from the four corners, for a soft full-frame wash.',
      spectralmap: 'Maps brightness across a stretch of the colour wheel: darks at one hue, lights at the other, either way round. Protect skin keeps faces their own colour; Affects colours only the darks, mids or lights.',
    palettemap: 'Snaps every colour to the nearest one in a small palette, like a poster print, or lays your colours over the tones, darkest on the shadows.',
    polarcoords: 'Wraps the frame around a circle, or unwraps a circle into a straight strip. The Direction switch is which way.',
    bend: 'Curves the layer as though it were printed on a page being bent.',
    glass: 'Refracts the picture through rippled glass: sharp edges break up, colour stays.',
    curl: 'Swirls the picture in rings around a point, like a slow whirlpool.',
    cartoonwobble: 'Redraws every outline a few times a second, like a hand-drawn film.',
    fractalwarp: 'Pushes the picture around with fractal noise, organic, not geometric.',
    turbulentdisplace: 'The same idea with more control: Detail sets whether it is a slow churn or a fine crawl.',
    hextiles: 'Rebuilds the picture out of flat hexagons, turned to any angle.',
    innerpinch: 'Squeezes the middle of the frame while the edges stay pinned.',
    squeeze: 'Pinches the layer in at the waist, or bulges it out.',
    tunnel: 'Pulls the frame into a receding tunnel around the centre.',
    stretchseg: 'Grabs one horizontal band and stretches it: the glitchy pulled-taffy smear.',
    tileshift: 'Chops the frame into tiles and slides alternate rows sideways.',
    wrapshift: 'Slides the picture across the frame, and whatever leaves one edge comes back in the other. Keyframe it from 0 to 100% for a seamless loop.',
    tilerotate: 'Chops the frame into tiles and rotates each one in place.',
    squish: 'Makes the canvas edges solid: a layer sliding off-frame squashes against the edge instead of being cut off. Pair it with a Bounce ease on Position and the impact squash comes free.',
    displacemap: 'Pushes each pixel by the colour of another layer at that spot: red moves it sideways, green up and down.',
    polardisplace: 'The same, in circles: another layer’s brightness pushes pixels toward or around the centre.',
    checker: 'Draws a checkerboard over the layer.',
    grid: 'Draws a grid of lines over the layer.',
    dots: 'Covers the layer in a regular dot pattern.',
    stripes: 'Covers the layer in even stripes.',
    clouds: 'Draws drifting clouds over the picture, with clear sky between them: Cover sets how much is cloud, and the undersides are shaded. Look Fog is a soft grey haze over everything instead.',
    rays: 'Fires straight rays out of a point you place, like light through a gap.',
    blocknoise: 'Random rectangular blocks of corruption: the look of a dropped signal.',
    starfield: 'Scatters stars across the frame.',
    grunge: 'Grimy blotches and speckle, for dirtying up something too clean. Boil makes the dirt crawl.',
    lensflare: 'A lens flare from a light you position, with the streaks and ghosts a real one throws.',
    hexarray: 'A honeycomb of hexagons over the frame.',
    fractalridges: 'Ridged fractal noise that churns in place: rock, cloth or turbulence, depending on Scale and Sharpness. Colour it flat, tinted, as a two-stop gradient or a full spectrum, and Overlay decides whether it sits on the picture or replaces it.',
    contourstrips: 'Slices the brightness range into flat bands and colours them, like a topographic map. Flow speed keeps the bands moving through the tones.',
    voronoi: 'Breaks the frame into organic cells, the pattern of cracked mud or a giraffe’s coat.',
    lightning: 'Draws branching lightning bolts across the layer.',
    halftonelines: 'Rebuilds the image out of lines of varying weight, like an engraving, in any ink on any paper.',
      crosshatch: 'Redraws the image in crossed pen strokes, denser where it is darker, over the picture, or in ink on paper.',
      contourlines: 'Draws a line wherever the brightness crosses a level: the picture as a contour map, its lines flowing through the tones if you like, every few drawn bold.',
    edgeglow: 'Blooms a glow out of the edges, in a colour you choose. Glow on Layer traces the layer’s own outline, so a flat shape or a line of text glows; Media finds the contrast edges inside the picture; Both does the two together.',
    electricedges: 'Edges that crackle and glow, and keep moving: a live-wire outline.',
    glowscan: 'A band of light sweeps across the layer over and over.',
    smoothedges: 'Feathers the layer’s outline so it fades out instead of stopping dead.',
    roughenedges: 'Eats the layer’s outline away into a torn, ragged edge.',
    smoothbevel: 'Rounds and lights the layer’s edge so it reads as a raised, moulded surface.',
      mosaic: 'Averages the picture into large blocks. Coarser and blockier than Pixelate, with grout between the tiles if you like.',
      unsharpmask: 'Sharpening with a radius: you set how WIDE the detail it hardens is, not just how much, leaving faces smooth or only the darks, mids or lights hardened if you like.',
    linstreaks: 'Smears the bright parts into straight streaks along an angle.',
    spinstreaks: 'Smears the bright parts into arcs around the centre.',
    zoomstreaks: 'Smears the bright parts outward from the centre, like a zoom during the exposure.',
    innerblur: 'Blurs inward from the layer’s edge and leaves the middle sharp.',
    wipe: 'Reveals or hides the layer behind a straight line at any angle. Keyframe Progress to run it.',
    radialwipe: 'The same, but the line sweeps around like a clock hand.',
    solidmatte: 'Replaces everything the layer covers with one flat colour, keeping only its shape.',
    mattechoker: 'Eats into or fattens the layer’s edge by a few pixels, for tightening a key that left a rim.',
      mattefringe: 'Draws a coloured band along the layer’s edge: painted, as light or as shade, all round or on one side only.',
      touchup: 'Paints out a rectangle of the frame using the pixels around it: for a logo, a boom mic, a sign. A box or an oval, turned to any angle.',
    gridrepeat: 'Repeats the layer in a grid.',
      linearrepeat: 'Repeats the layer in a line: the copies painted or laid on as light, and tinted a colour if you like, the furthest the most.',
      scatterarray: 'Scatters loose copies of the layer around it, each one nudged, turned and resized a little, in front of it or behind, painted or as light. Every other repeat here is a neat grid or line: this is the untidy one. Change Seed to re-roll the arrangement.',
    radialrepeat: 'Repeats the layer in a ring around the centre.',
    mirrortile: 'Tiles the frame with alternating mirrored copies, so the joins are seamless.',
    blink: 'Switches the layer on and off at a steady rate.',
    flicker: 'Flickers the opacity irregularly, like a failing bulb.',
    flashdark: 'Darkens the picture in flashes: at random, or on a steady beat, a double hit or a build-up, like a black wash pulsing over it. The layer never disappears, because only its brightness moves, not its opacity.',
    pulseopacity: 'Fades the layer smoothly in and out, over and over.',
    dissolve: 'Punches random holes in the layer. Keyframe Amount to dissolve it away.',
    blockdissolve: 'The same, in blocks rather than single pixels: a chunkier, more digital exit.',
    swing: 'Rocks the layer back and forth like a pendulum.',
    spin: 'Rotates the layer continuously.',
    pulse: 'Breathes the layer’s size in and out.',
    drift: 'Slides the layer steadily in one direction, forever.',
    orbit: 'Carries the layer round a circle without rotating it.',
    counter: 'Counts a number up or down. Keyframe Progress and it animates between the two ends.',
    textprogress: 'Types the text on, character by character, as Progress runs.',
    textrandomizer: 'Scrambles the characters and resolves them into the real text.',
      textspacing: 'Widens or tightens the gaps between letters, or keeps them spreading apart on their own, the slow film-title look. Also carries Line height.',
      textcurve: 'Bends the line of text along an arc, each letter turned to follow it or standing upright.',
    textreverse: 'Reverses the text: by character, by word or by line.',
      textrepeat: 'Echoes the text a number of times: on one line, stacked or a few to a line, with spaces, dots, commas, slashes, bars or dashes between.',
      textpad: 'Pads the text to a fixed width: zeros, spaces, dots, dashes, underscores or stars, before it, after it or on both sides.',
      texttransform: 'Forces the text to UPPERCASE, lowercase, Title Case, Sentence case, aLtErNaTiNg or sWAP cASE without retyping it.',
      timecode: 'Shows the running time of the clip, in the format you pick, at any speed, for a time-lapse clock, with or without its leading zero.',
      solarize: 'Inverts everything above a brightness cut, the way overexposed film does, into a colour if you like, and stretched to full contrast.',
      channelremap: 'Swaps the red, green and blue channels around. The fastest way to a completely alien palette, over the whole picture or just its darks, mids or lights, faces kept if you like.',
    cube3d: 'Wraps the layer onto a rotating cube.',
    box3d: 'Wraps the layer onto a box you can set the proportions of.',
    cylinder3d: 'Wraps the layer around a cylinder: a can, a column, a rolling banner.',
    sphere3d: 'Wraps the layer onto a sphere, like a globe or a planet.',
    ellipsoid3d: 'A sphere you can stretch: an egg, a capsule, a squashed ball.',
    torus3d: 'Wraps the layer onto a ring doughnut.',
    ring3d: 'A flat ring standing in space, textured with the layer.',
    pyramid3d: 'Wraps the layer onto a four-sided pyramid.',
    octahedron3d: 'Wraps the layer onto an eight-sided solid: two pyramids base to base.',
    hexprism3d: 'Wraps the layer onto a six-sided prism.',
    starprism3d: 'Wraps the layer onto a star-shaped prism: a star with depth.',
    starpoly3d: 'Wraps the layer onto a spiked star ball.',
    heart3d: 'Wraps the layer onto a solid heart.',
    hollowbox3d: 'A box with no front, so you can see inside it.',
    axiscross3d: 'Three bars crossing at right angles: a 3D plus sign, good as a scene axis.',
      pagecurl: 'Peels a corner of the layer up like a page turning, with the back lit: the picture reversed, a plain paper colour, or see-through.',
    fliplayer: 'Turns the layer over like a card, horizontally, vertically or both. At 180° it is a mirror; keyframe Flip from 0 to 180 to watch it turn. Set Back to Another layer and the card turns over to a different picture.',
    rasterextrude: 'Extrudes the layer back into depth, so flat art becomes a solid slab with shaded sides, in any colour, and tapering away if you like.',
  };
  function paramWords(def) {
    const out = [];
    if (Array.isArray(def.params)) def.params.forEach(function (p) { if (p.label && !p.retired) out.push(String(p.label)); });
    else if (def.label && def.param) out.push(String(def.label));
    if (def.color) out.push(def.colorLabel || 'Colour');
    if (def.layer) out.push(def.layerLabel || 'Source');
    return out;
  }
  const SEARCH_ALIASES = {
    texttransform:     ['uppercase', 'lowercase', 'caps', 'title case', 'per-letter motion', 'alternating case', 'swap case'],
    turbulentdisplace: ['drift field', 'random displacement', 'noise warp'],
    rays:              ['star burst', 'starburst', 'star', 'energy rays'],
    framestutter:      ['step time', 'time quantization', 'stop motion', 'choppy', 'strobe'],
    lumamatte:         ['brightness stencil', 'luma stamper', 'luminance key'],
    fractalridges:     ['turbulence', 'fractal noise', 'clouds', 'fractal ridges'],
    linearrepeat:      ['repeat', 'duplicate array', 'copies', 'echo'],
    scatterarray:      ['scatter repeat', 'scatter field', 'random repeat', 'strew'],
    gridrepeat:        ['repeat grid', 'scatter field'],
    radialrepeat:      ['repeat around', 'circular repeat'],
    wrapshift:         ['offset', 'wrap around', 'loop shift'],
    objectblur:        ['echo keyframes', 'ghost trail', 'motion trail'],
    cutout:            ['remove background', 'background remover', 'cutout', 'person', 'people', 'portrait', 'subject', 'see through'],
    chromakeypro:      ['advanced chroma key', 'green screen', 'key spill'],
    smoothedges:       ['feather', 'soften edge', 'smooth edges'],
    stretchseg:        ['stretch axis', 'stretch segment'],
    shake:             ['auto shake', 'camera shake'],
    wiggle:            ['random jitter', 'jitter'],
    cartoonwobble:     ['boil', 'boiling line', 'line boil', 'hand drawn', 'hand-drawn', 'wiggle', 'wiggly', 'squiggle', 'sketchy', 'on threes', 'animated line'],
    starfield:         ['simple starfield', 'stars'],
    lightning:         ['bolt', 'lightning'],
    weather:           ['snow', 'rain', 'weather', 'snowfall', 'rainfall', 'storm', 'confetti', 'embers', 'ash', 'dust', 'petals', 'blossom', 'bubbles'],
    huecycle:          ['rainbow', 'disco', 'strobe', 'colour flash', 'color cycle', 'hue cycle', 'colour change'],
    softskin:          ['beauty', 'smooth', 'face', 'skin', 'retouch', 'blemish', 'airbrush'],
    oilpaint:          ['painting', 'painterly', 'art', 'brush', 'watercolour', 'oil'],
    glitter:           ['sparkle', 'shine', 'star', 'twinkle', 'glitter', 'bling'],
    censor:            ['blur face', 'hide', 'mosaic', 'privacy', 'number plate', 'pixelate box', 'black bar', 'redact'],
    popart:            ['warhol', 'four colour', 'grid', 'comic', 'pop art', 'poster', 'collage'],
    timeecho:          ['echo', 'afterimage', 'ghost', 'onion skin', 'time trail', 'light painting', 'motion echo', 'trails'],
    starglow:          ['star filter', 'cross screen', 'star glow', 'starlight', 'twinkle', 'sparkle', 'shine', 'bling', 'star'],
    colorwheels:       ['lift', 'gamma', 'gain', 'colour wheels', 'color wheels', 'lift gamma gain', 'split tone', 'colour grade', 'color grade', 'grading'],
    tonecurve:         ['curves', 'curve', 'tone curve', 'rgb curve', 's curve', 'contrast curve', 'crushed blacks', 'matte blacks'],
    hslmixer:          ['hsl', 'hsl mixer', 'colour mixer', 'color mixer', 'hue saturation', 'bluer sky', 'greener grass', 'selective colour', 'selective color'],
    colorflash:        ['white flash', 'flash', 'dip to white', 'flash frame', 'beat flash', 'strobe', 'transition'],
    shapewipe:         ['iris', 'iris wipe', 'circle wipe', 'heart wipe', 'star wipe', 'box wipe', 'reveal', 'transition'],
    filmdamage:        ['old film', 'vintage', 'scratches', 'dust', 'projector', 'film burn', 'retro', 'aged', 'damaged', 'super 8', 'silent film'],
    audiospectrum:     ['audio spectrum', 'spectrum', 'visualiser', 'visualizer', 'equaliser', 'equalizer', 'eq', 'sound bars', 'audio bars', 'music', 'beat', 'sound wave', 'waveform', 'audio react'],
    wordhighlight:     ['karaoke', 'karaoke captions', 'word by word', 'active word', 'lyrics', 'tiktok captions', 'subtitle highlight', 'highlight words'],
    odometer:          ['odometer', 'counter', 'count up', 'rolling digits', 'rolling numbers', 'digit roll', 'mechanical counter', 'flip counter', 'scoreboard', 'tally'],
      textcolors:        ['rainbow text', 'rainbow', 'colour text', 'color text', 'multicolour', 'multicolor', 'multi colour', 'running colours', 'colour changing', 'disco', 'chase lights'],
      textswell:         ['wave', 'swell', 'grow letters', 'bulge text', 'pulse letters', 'loud', 'karaoke wave', 'bounce letters'],
      textflip:          ['turn letters', 'rotate letters', 'spin letters', 'flip text', 'split flap', 'departure board', '3d letters'],
      textmarker:        ['highlighter', 'highlight', 'highlight text', 'marker pen', 'text background', 'swipe', 'brush behind text'],
      textpen:           ['underline', 'hand drawn', 'hand-drawn', 'scribble', 'circle word', 'circle text', 'strike through', 'strikethrough', 'cross out', 'squiggle', 'wavy line', 'doodle'],
      textstack:         ['echo text', 'outline text', 'hollow text', 'repeated text', 'stacked text', 'text layers', 'scrolling text', 'copies'],
      textransom:        ['cut out letters', 'cutout', 'collage', 'magazine letters', 'newspaper letters', 'paper letters', 'scrapbook', 'punk', 'zine'],
    clarity:           ['clarity', 'dehaze', 'de-haze', 'haze', 'remove haze', 'fog', 'defog', 'mist', 'structure', 'punch', 'local contrast', 'detail', 'crisp'],
    bwmixer:           ['black and white', 'black & white', 'b&w', 'mono', 'monochrome', 'grayscale', 'greyscale', 'infrared', 'channel mixer', 'bw mixer', 'colour filter', 'color filter', 'red filter'],
    cartoon:           ['cartoon', 'cartoonify', 'comic', 'comic book', 'toon', 'cel', 'cel shading', 'anime', 'animated', 'ink', 'inked', 'outline', 'outlines', 'drawing'],
    blinds:            ['venetian', 'venetian blinds', 'blinds', 'blind', 'slats', 'stripes wipe', 'blinds wipe', 'blinds transition', 'transition', 'reveal'],
    radiowaves:        ['radio waves', 'radio', 'rings', 'ripple rings', 'pulse', 'pulse rings', 'signal', 'sonar', 'radar', 'ping', 'concentric', 'circles', 'broadcast', 'wifi', 'heartbeat'],
    lensmag:           ['magnifier', 'magnifying glass', 'magnify', 'loupe', 'lens', 'zoom circle', 'zoom in', 'enlarge', 'zoom lens', 'close up', 'spyglass'],
    circlearray:       ['circle array', 'circular array', 'radial array', 'circle repeat', 'ring of copies', 'copies around', 'around', 'circular', 'clone', 'copies', 'wreath', 'flower', 'rosette', 'mandala'],
    moshbloom:         ['datamosh', 'data mosh', 'mosh', 'moshing', 'glitch', 'bloom', 'pixel bleed', 'smear', 'melt', 'compression', 'p-frame', 'i-frame', 'keyframe removal', 'glitch transition'],
    splittone:         ['split toning', 'split tone', 'split-tone', 'tint', 'teal and orange', 'grade', 'colour grade', 'color grade', 'shadows highlights colour', 'shadows highlights color', 'warm and cool', 'cinematic'],
    gradientwipe:      ['gradient wipe', 'luma wipe', 'luminance wipe', 'brightness wipe', 'map wipe', 'custom wipe', 'texture wipe', 'transition', 'reveal'],
    fractalnoise:      ['fractal noise', 'fractal', 'noise', 'perlin', 'perlin noise', 'value noise', 'turbulent', 'turbulence', 'ridged', 'smoke', 'marble', 'organic', 'texture'],
    deflicker:         ['deflicker', 'de-flicker', 'flicker fix', 'fix flicker', 'remove flicker', 'flicker removal', 'anti flicker', 'brightness flicker', 'exposure flicker', 'timelapse', 'time lapse', 'strobing', 'steady brightness'],
    laserbeam:         ['laser', 'laser beam', 'beam', 'energy beam', 'light beam', 'neon line', 'glowing line', 'sci-fi'],
    rasterextrude:     ['side darken'],
    titlewarp:         ['title warp', 'warp text', 'text warp', 'warp title', 'warped text', 'word art', 'wordart', 'wavy text', 'flag text', 'arch text', 'bulge text', 'fish text', 'rise text', 'inflate text', 'squeeze text', 'twist text'],
    spillsuppressor:   ['despill', 'de-spill', 'spill remover', 'key spill cleaner', 'green spill', 'blue spill', 'green fringe', 'green edge', 'green cast', 'green rim', 'colour spill', 'color spill'],
    autograde:         ['auto grade', 'auto colour', 'auto color', 'auto levels', 'auto contrast', 'auto tone', 'auto fix', 'colour correction', 'color correction', 'colour correct', 'color correct', 'fix colour', 'fix color', 'dull', 'washed out', 'flat footage'],
    bokeh:             ['bokeh', 'bokeh lights', 'fairy lights', 'light orbs', 'orbs', 'out of focus lights', 'blurry lights', 'city lights', 'christmas lights', 'dreamy lights', 'circles of light', 'floating lights', 'glowing circles'],
    asciiart:          ['ascii', 'ascii art', 'text art', 'characters', 'letters', 'symbols', 'typed art', 'terminal', 'matrix', 'code', 'hacker', 'binary', 'zeros and ones', 'old computer', 'retro computer', 'teletext'],
    ledscreen:         ['led', 'led wall', 'led screen', 'led panel', 'stadium screen', 'video wall', 'concert screen', 'lamps', 'light panel', 'big screen', 'pixel screen'],
    filmburn:          ['film burn', 'burn', 'light leak', 'leak', 'film roll', 'end of the roll', 'burnt film', 'hot flash', 'orange flash', 'film transition'],
    dustscratch:       ['dust', 'scratches', 'scratch', 'old film', 'old movie', 'projector', 'hairs', 'specks', 'dirt', 'dirty film', '8mm', '16mm', 'worn film', 'silent film', 'vintage film'],
    letterpicture:     ['letter picture', 'letters', 'words', 'text portrait', 'typography portrait', 'made of text', 'made of words', 'picture of words', 'my words', 'type art', 'lyrics'],
    starglint:         ['star glint', 'glint', 'stars', 'star filter', 'cross filter', 'sparkle', 'sparkles', 'twinkle', 'glitter', 'bling', 'shine', 'shiny', 'sun on water', 'headlights', 'chrome', 'jewellery', 'lens star'],
    floormirror:       ['floor reflection', 'reflection', 'reflect', 'mirror floor', 'wet floor', 'wet ground', 'shiny floor', 'puddle', 'water reflection', 'glass floor', 'product shot'],
    shatter:           ['shatter', 'broken glass', 'glass', 'smash', 'break', 'crack', 'cracks', 'pieces', 'explode', 'shards', 'fall apart', 'breaking glass', 'glass transition'],
    flames:            ['flames', 'fire', 'burning', 'on fire', 'burn', 'flame', 'fire text', 'blaze', 'inferno', 'campfire', 'torch'],
    rainglass:         ['rain on glass', 'rain', 'raindrops', 'drops', 'water drops', 'window', 'wet window', 'mist', 'fog', 'foggy glass', 'condensation', 'wet glass', 'storm', 'rainy'],
    prism:             ['prism', 'crystal', 'glass', 'rainbow', 'ghost copies', 'lens prism', 'kaleidoscope', 'refraction', 'dreamy', 'fractal lens', 'copies'],
    printshop:         ['screen print', 'poster print', 'poster', 'print', 'printed', 'spot colours', 'ink', 'inks', 'gig poster', 'misprint', 'paper', 'halftone', 'zine', 'three colours'],
    waterlight:        ['water light', 'caustics', 'pool', 'pool light', 'underwater', 'under water', 'swimming pool', 'sea', 'ocean', 'ripples', 'water', 'light net'],
    thermal:           ['hot colour', 'hot color'],
    ripple:            ['circular ripple'],
    lightglow:         ['light glow'],
    longshadow:        ['long shadow'],
    halftonelines:     ['halftone lines'],
    darkglow:          ['dark glow'],
    edgeglow:          ['edge glow'],
    contourlines:      ['contour lines'],
    iridescence:       ['iridescence'],
    fractalwarp:       ['fractal warp'],
    innerglow:         ['inner glow'],
    linstreaks:        ['linear streaks'],
    blink:             ['blink'],
    blockdissolve:     ['block dissolve'],
    gradientoverlay:   ['gradient overlay'],
    roughenedges:      ['roughen edges'],
    electricedges:     ['electric edges'],
    glowscan:          ['glow scan'],
    spinstreaks:       ['spin streaks'],
    smoothbevel:       ['smooth bevel'],
    zoomstreaks:       ['zoom streaks'],
    innerblur:         ['inner blur'],
    contourstrips:     ['contour strips'],
    innerpinch:        ['inner pinch'],
    ellipsoid3d:       ['ellipsoid'],
    hexprism3d:        ['hexagonal prism'],
    starprism3d:       ['star prism'],
    softglow:          ['soft glow'],
    spotcolor:         ['spot colour', 'spot color'],
    fourcolor:         ['four-colour gradient', 'four colour gradient', 'four-color gradient', 'four color gradient'],
    spectralmap:       ['spectral map'],
    radialshadow:      ['radial shadow'],
    voronoi:           ['voronoi cells', 'voronoi'],
    tunnel:            ['tunnel'],
    tileshift:         ['tile shift'],
    tilerotate:        ['tile rotate'],
    palettemap:        ['palette map', 'palette', 'game boy'],
    bulge:             ['pinch', 'bulge', 'pinch bulge', 'bloat'],
    stroke:            ['stroke colour', 'stroke color', 'stroke', 'sticker'],
    halftone:          ['halftone dots', 'halftone', 'print dots', 'comic dots'],
    squeeze:           ['squeeze', 'waist', 'barrel'],
    channelremap:      ['channel remap', 'swap channels', 'swap colours', 'swap colors'],
    hextiles:          ['hexagon tiles', 'hexagon', 'hexagons'],
    polardisplace:     ['polar displacement', 'polar'],
  };
  Object.setPrototypeOf(SEARCH_ALIASES, null);
  FM.fxSearchAliases = SEARCH_ALIASES;
  function auWords(s) {
    return s.replace(/color/g, 'colour').replace(/gray/g, 'grey').replace(/center(?=(?:ed|ing)\b)/g, 'centr').replace(/cente(?:r|\b)/g, 'centre').replace(/analog\b/g, 'analogue')
      .replace(/(behavi|fav|neighb)or/g, '$1our').replace(/(\w\w[^s\W])iz(?=(?:e[drs]?|ers|ing|ations?)?\b)/g, '$1is');
  }
  function usWords(s) {
    return s.replace(/colour/g, 'color').replace(/grey/g, 'gray').replace(/centre(?=s?\b)/g, 'center').replace(/centr(?=(?:ed|ing)?\b)/g, 'center').replace(/analogue\b/g, 'analog')
      .replace(/(behavi|fav|neighb)our/g, '$1or').replace(/(\w\w[^s\W])is(?=(?:e[drs]?|ers|ing|ations?)?\b)/g, '$1iz');
  }
  function alsoOf(def) { return [].concat(paramWords(def), def.tags || [], SEARCH_ALIASES[def.type] || [], [def.type]); }
  function tagsOf(def) {
    const cat = CATEGORY_LABELS[CATEGORY_OF[def.type] || 'stylize'] || '';
    const words = [].concat(
      String(def.label || '').split(/[^A-Za-z0-9]+/),
      cat.split(/[^A-Za-z0-9]+/),
      paramWords(def).join(' ').split(/[^A-Za-z0-9]+/),
      def.tags || [],
      SEARCH_ALIASES[def.type] || [],
      [def.type]
    );
    const seen = {}, out = [];
    words.forEach(function (w) {
      w = auWords(String(w || '').trim().toLowerCase());
      if (w.length < 2) return;
      if (seen[w]) return; seen[w] = 1; out.push(w);
    });
    return out;
  }
  function describeOf(def) {
    const cat = CATEGORY_LABELS[CATEGORY_OF[def.type] || 'stylize'] || 'Effect';
    const ctrl = paramWords(def);
    if (!ctrl.length) return cat + '. No settings: it either is or it isn\u2019t.';
    if (ctrl.length === 1) return cat + '. One control: ' + ctrl[0] + '.';
    return cat + '. Controls: ' + ctrl.slice(0, 5).join(', ') + (ctrl.length > 5 ? '\u2026' : '') + '.';
  }
  const REG = Object.create(null);
  (FM.EFFECTS || []).concat(FM.SIMPLE_EFFECTS || []).forEach(def => {
    REG[def.type] = {
      id: def.type, type: def.type, label: def.label,
      desc: def.desc || DESCRIPTIONS[def.type] || describeOf(def),
      tags: tagsOf(def),
      also: alsoOf(def),
      category: CATEGORY_OF[def.type] || 'stylize',
      params: paramsOf(def),
      appliesTo: TEXT_ONLY[def.type] ? 'text' : (MEDIA_ONLY[def.type] ? 'media' : 'all'),
      hidden: !!def.hidden,
      _def: def,
    };
  });
  const plainWords = s => String(s == null ? '' : s).normalize('NFKD').toLowerCase().replace(/[\p{M}'’]+/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const NO_SPACES = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
  FM.searchRank = function (items, typed, read) {
    const raw = String(typed == null ? '' : typed).trim().toLowerCase();
    if (!raw) return items.map(it => ({ item: it, rank: 0 }));
    const whole = plainWords(raw), words = whole.split(' ').filter(Boolean), both = {}, out = [];
    words.concat(whole).forEach(w => { both[w] = [w, auWords(w), usWords(w)]; });
    items.forEach((it, i) => {
      const r = read(it) || {}, f = [r.name, (r.also || []).join(' '), r.cat, r.desc].map(plainWords);
      const place = w => {
        if (f[0] === w) return 1;
        if (f[0].indexOf(w) === 0) return 2;
        const k = f.findIndex(s => (' ' + s).indexOf(' ' + w) >= 0 || (NO_SPACES.test(w) && s.indexOf(w) >= 0));
        return k < 0 ? 9 : 3 + k;
      };
      const at = w => Math.min.apply(null, both[w].map(place));
      const rank = whole ? Math.min(at(whole), Math.max.apply(null, words.map(at)) + 0.5) : String(r.name || '').toLowerCase().indexOf(raw) >= 0 ? 3 : 9;
      if (rank < 9) out.push({ item: it, rank: rank, i: i });
    });
    return out.sort((a, b) => a.rank - b.rank || a.i - b.i);
  };
  const CATEGORY_WAS = { drawing: 'Drawing / Edge', opacity: 'Opacity / Visibility' };
  FM.FX_CATEGORIES = CATEGORY_ORDER
    .filter(key => Object.keys(REG).some(t => REG[t].category === key && !REG[t].hidden))
    .map(key => ({ key: key, label: CATEGORY_LABELS[key] || key, was: CATEGORY_WAS[key] || '' }));
  FM.fxUnitOf = function (p) { return p && p.percent ? { k: 100, unit: '%' } : { k: 1, unit: (p && p.unit) || '' }; };
  FM.fxAliases = { types: Object.create(null), params: Object.create(null) };
  const hasOwnA = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  function aliasResolve(type, key, have, table) {
    for (let hops = 0; hops < 8 && !have(type) && hasOwnA(table.types, type) && typeof table.types[type] === 'string'; hops++) type = table.types[type];
    const live = have(type);
    if (key !== undefined && live) {
      const pa = hasOwnA(table.params, type) ? table.params[type] : null;
      for (let hops = 0; pa && hops < 8 && live.indexOf(key) < 0 && hasOwnA(pa, key) && typeof pa[key] === 'string'; hops++) key = pa[key];
    }
    return { type: type, key: key };
  }
  const liveKeys = (t) => (REG[t] ? REG[t].params.map(p => p && p.key) : null);
  const PLAYS = {
    textprogress: ['progress', 0, 1], textrandomizer: ['progress', 0, 1], counter: ['progress', 0, 1], odometer: ['progress', 0, 1],
    wipe: ['progress', 0, 1], radialwipe: ['progress', 0, 1], shapewipe: ['progress', 0, 1], blinds: ['progress', 0, 1], gradientwipe: ['progress', 0, 1],
    dissolve: ['amount', 1, 0], blockdissolve: ['amount', 1, 0], dispersion: ['progress', 1, 0],
  };
  const PATTERNS = { grid: 1, dots: 1, checker: 1, stripes: 1 };
  const PLAY_S = 1.5, PLAY_SHARE = 0.6;
  const FLAT = {
    tint: { amount: 1, preserve: 0, mode: 0 }, gradientoverlay: { blend: 0, amount: 1 }, fourcolor: { blend: 0, amount: 1 },
    colorbalance: { red: 25, green: 0, blue: -25, range: 0, preserve: 0 }, innerblur: { edge: 0 },
  };
  const flatLayer = (l) => !!l && (l.type === 'text' || l.type === 'caption' || l.type === 'shape') && !(FM.fillModeOf && FM.fillModeOf(l) === 'media');

  FM.fxRegistry = {
    get: function (id) { return REG[id] || null; },
    gates: function () { return { mediaOnly: Object.keys(MEDIA_ONLY), textOnly: Object.keys(TEXT_ONLY), adjOk: Object.keys(ADJ_OK) }; },
    all: function () { return (FM.EFFECTS || []).map(d => REG[d.type]).filter(e => e && !e.hidden); },
    byCategory: function (catKey) {
      const l = (FM.EFFECTS || []).map(d => REG[d.type]).filter(e => e && !e.hidden && e.category === catKey), take = ids => ids.map(id => l.find(e => e.id === id)).filter(Boolean), first = take(['hit']), four = take(['impactshake', 'beatshake', 'handheldshake', 'rumbleshake']);
      return first.length || four.length ? [].concat.apply(first, l.filter(e => first.indexOf(e) < 0 && four.indexOf(e) < 0).map(e => e.id === 'shake' ? [e].concat(four) : [e])) : l;
    },
    allIncludingHidden: function () { return (FM.EFFECTS || []).map(d => REG[d.type]); },
    categories: function () { return FM.FX_CATEGORIES; },
    migrate: function (f) {
      if (!f || typeof f !== 'object' || typeof f.type !== 'string') return f;
      const tbl = FM.fxAliases;
      if (!tbl) return f;
      const type = aliasResolve(f.type, undefined, liveKeys, tbl).type;
      const src = (f.params && typeof f.params === 'object') ? f.params : null;
      let out = null;
      if (src && REG[type]) {
        const keys = Object.keys(src);
        for (let i = 0; i < keys.length; i++) {
          const nk = aliasResolve(type, keys[i], liveKeys, tbl).key;
          if (nk === keys[i]) continue;
          if (!out) { out = {}; keys.forEach(k => { if (aliasResolve(type, k, liveKeys, tbl).key === k) out[k] = src[k]; }); }
          if (!hasOwnA(src, nk)) out[nk] = src[keys[i]];
        }
      }
      if (type === f.type && !out) return f;
      return Object.assign({}, f, { type: type, params: out || src || f.params });
    },
    aliasResolve: aliasResolve,
    paramsOf: function (id) { return (REG[id] && REG[id].params) || []; },
    followedColour: function (id, key, params, t) {
      const rows = this.paramsOf(id), row = rows.filter(q => q && q.key === key)[0];
      if (!row) return undefined;
      if (!row.follows) return row.legacy != null ? row.legacy : row.default;
      const lead = params ? params[row.follows] : undefined;
      if (!row.followMix) return FM.evalProp(lead, t) || row.default;
      const leadRow = rows.filter(q => q && q.key === row.follows)[0];
      let hex = lead == null ? (leadRow && (leadRow.legacy != null ? leadRow.legacy : leadRow.default)) : FM.evalProp(lead, t);
      hex = String(hex || row.default).replace('#', '');
      if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
      const m = row.followMix;
      return '#' + [0, 2, 4].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) || 0, v = Math.round(c + (255 - c) * m); return (v < 16 ? '0' : '') + v.toString(16); }).join('');
    },
    makeInstance: function (id) {
      const e = REG[id]; if (!e) return null;
      const params = {};
      e.params.forEach(p => { if (!p.follows) params[p.key] = p.plain !== undefined ? p.plain : p.default; });
      return { type: e.type, enabled: true, params: params };
    },
    asSaved: function (inst, had) {
      const e = inst && REG[inst.type]; if (!e || !inst.params) return inst;
      e.params.forEach(p => { if (p.legacy !== undefined && !(had && Object.prototype.hasOwnProperty.call(had, p.key))) delete inst.params[p.key]; });
      return inst;
    },
    inkFor: function (inst, layer) {
      const ink = inst && hasOwnA(PATTERNS, inst.type) && inst.params.color, hex = s => {
        const h = String(s || '').replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])[0-9a-f]?$/i, '#$1$1$2$2$3$3'); return /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(h) ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : null;
      };
      if (!ink || !layer || (layer.type !== 'text' && layer.type !== 'shape') || !FM.fillModeOf || FM.fillModeOf(layer) !== 'solid') return ink;
      const a = hex(ink), b = hex(FM.evalProp(layer.type === 'text' ? layer.color : layer.fill, FM.time || 0));
      if (!a || !b || Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])) >= 40) return ink;
      return b[0] * 0.299 + b[1] * 0.587 + b[2] * 0.114 > 127 ? '#000000' : '#ffffff';
    },
    newInstance: function (id, layer) {
      const inst = this.forLayer(this.makeInstance(id), layer), play = inst && hasOwnA(PLAYS, inst.type) ? PLAYS[inst.type] : null;
      const s = layer ? +layer.start || 0 : 0, from = Math.max(0, s), len = layer ? s + (+layer.duration || 0) - from : 0;
      if (play && len > 0) inst.params[play[0]] = { kf: [{ t: from, v: play[1], e: 'linear' }, { t: from + Math.min(PLAY_S, len * PLAY_SHARE), v: play[2], e: 'easeOut' }] };
      return inst;
    },
    strikes: function (type) { return type === 'hit' || type === 'impactshake' ? 1 : type === 'beatshake' || type === 'rumbleshake' ? 2 : 0; },
    hitHere: function (inst, layer, at, exact) {
      const how = inst ? this.strikes(inst.type) : 0, p = how && layer && inst.params; if (!p || FM.isAnimated(p.delay) || Math.round(+FM.evalProp(p.when || 0, at))) return inst;
      const s = +layer.start || 0, from = FM.hitFrom(layer, FM.scene), off = at - from, end = (layer.type === 'group' && FM.groupDescendants ? FM.groupDescendants(layer.id) : []).reduce((m, v) => v.type === 'group' ? m : Math.max(m, (+v.start || 0) + (+v.duration || 0)), s + (+layer.duration || 0)), on = off >= (exact || how > 1 ? 0.001 : 0.25) && at < end;
      p.delay = on ? Math.floor(off * 1000 + 1e-6) / 1000 : 0; p.base = on ? from - s : -1;
      return inst;
    },
    hitFree: function (fx) {
      const free = e => e && this.strikes(e.type) && e.params && +e.params.base >= 0 ? Object.assign({}, e, { params: Object.assign({}, e.params, { base: -1 }) }) : e;
      return FM.isFxContainer && FM.isFxContainer(fx) ? (fx.effects.some(k => free(k) !== k) ? Object.assign({}, fx, { effects: fx.effects.map(free) }) : fx) : free(fx);
    },
    hitLoose: function (list) { FM.eachFx({ effects: list }, e => { if (this.strikes(e.type) && e.params && +e.params.base >= 0) e.params.base = -1; }); return list; },
    forLayer: function (inst, layer) {
      const rows = inst && REG[inst.type] ? REG[inst.type].params : []; rows.forEach(p => { if (p.plain !== undefined) inst.params[p.key] = p.default; });
      if (inst && hasOwnA(FLAT, inst.type) && flatLayer(layer)) Object.assign(inst.params, FLAT[inst.type]);
      const ink = this.inkFor(inst, layer); if (ink) inst.params.color = ink;
      return inst;
    },
    plays: function (id) { return hasOwnA(PLAYS, id) ? PLAYS[id].slice() : null; },
    supportsFilter: function (fx, layer) {
      if (!FM.isFxContainer || !FM.isFxContainer(fx) || !layer) return false;
      const kids = fx.effects || [];
      if (!kids.length) return false;
      return kids.every(k => k && typeof k.type === 'string' && this.supportsLayer(k.type, layer));
    },
    fitToLayer: function (fx, layer) {
      if (!fx || typeof fx.type !== 'string' || !layer) return null;
      fx = this.hitFree(fx);
      if (FM.isFxContainer && FM.isFxContainer(fx)) {
        const kept = (fx.effects || []).filter(k => k && typeof k.type === 'string' && this.supportsLayer(k.type, layer));
        if (!kept.length) return null;
        return Object.assign({}, fx, { effects: kept });
      }
      return this.supportsLayer(fx.type, layer) ? fx : null;
    },
    deadRowWhy: function (pd, layer) {
      if (pd && pd.adjNo && layer && layer.type === 'adjustment') return 'An adjustment layer grades colour only: ' + (pd.label || 'this') + ' needs a clip’s own pixels, so on an adjustment layer this slider does nothing. It works on a filter on a clip.';
      return null;
    },
    rowShown: function (fx, pd) {
      if (pd && pd.retired) return false;
      const w = pd && pd.showWhen;
      if (!w || !w.key) return true;
      const ctrl = (this.paramsOf(fx && fx.type) || []).filter(q => q && q.key === w.key)[0];
      const raw = fx && fx.params ? fx.params[w.key] : undefined;
      const cur = Number(raw == null ? (ctrl ? (ctrl.legacy != null ? ctrl.legacy : ctrl.default) : undefined) : FM.evalProp(raw, FM.time || 0));
      return Array.isArray(w.is) ? w.is.indexOf(cur) >= 0 : cur === Number(w.is);
    },
    takesEffects: function (layer) { return !!layer && layer.type !== 'camera'; },
    supportsLayer: function (id, layer) {
      const e = REG[id];
      if (!e || typeof e !== 'object' || !layer) return false;
      if (!FM.fxRegistry.takesEffects(layer)) return false;
      if (layer.type === 'null') return !!(FM.movesLayer && FM.movesLayer(id));
      if (e.appliesTo === 'media' && !(layer.type === 'video' || layer.type === 'image')) return false;
      if (e.appliesTo === 'text' && layer.type !== 'text') return false;
      if (layer.type === 'adjustment' && !ADJ_OK[id] && !(id === 'flashdark' && FM.fullEditor && FM.fullEditor())) return false;
      if (id === 'squish' && layer.type === 'group') return false;
      if (id === 'timeecho' && layer.type === 'group') return false;
      return true;
    },
  };
})(window.FM);
