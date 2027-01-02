(function () {
  'use strict';
  const FM = window.FM = window.FM || {};

  const VS = 'attribute vec2 p; varying vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
  const HEAD = [
    'precision highp float;',
    'precision highp sampler2D;',
    'varying vec2 uv;',
    'uniform sampler2D src;',
    'uniform sampler2D prev;',
    'uniform sampler2D aux;',
    'uniform sampler2D tab;',
    'uniform vec2 u_fmTab;',
    'uniform vec2 full;',
    'uniform vec2 res;',
    'uniform float u_fmFlip;',
    'uniform float u_fmEdge;',
    'vec2 fmIn(vec2 s){ return u_fmEdge < 0.5 ? clamp(s, 0.0, 1.0) : vec2(1.0) - abs(vec2(1.0) - mod(s, 2.0)); }',
    'vec4 fmSrc(vec2 s){ return texture2D(src, fmIn(s)); }',
    'vec4 fmPrev(vec2 s){ return texture2D(prev, fmIn(s)); }',
    'vec4 fmAux(vec2 s){ return texture2D(aux, fmIn(s)); }',
    'vec4 fmTab(vec2 i){ return texture2D(tab, (i + 0.5) / u_fmTab); }',
    'vec3 fmPlain(vec4 c){ return c.a > 0.0 ? min(c.rgb / c.a, vec3(1.0)) : vec3(0.0); }',
    'float fmLum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }',
    'vec2 fmCell(vec2 a, float b){ return floor((a + 0.01) / b); }',
    'float fmRem(float a, float b){ return a - b * floor((a + 0.01) / b); }'
  ].join('\n');
  const MAIN = 'void main(){ gl_FragColor = fmPix(vec2(uv.x, u_fmFlip > 0.5 ? 1.0 - uv.y : uv.y)); }';
  const VS3 = '#version 300 es\nin vec2 p; out vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
  const HEAD3 = '#version 300 es\n#define texture2D texture\nprecision highp int;\n' + HEAD.replace('varying vec2 uv;', 'in vec2 uv; out vec4 fmInk0;');
  const MAIN3 = MAIN.replace('gl_FragColor', 'fmInk0');

  const KEEP = 96e6;
  let _tab = null, _cv = null, _gl = null, _tex = null, _quad = null, _fbo = null, _dead = false, _fails = 0, _two = false, _half = false, _maxSize = 0, _dot = 1, _soft = false, _asSoft = null, _par = null, _run = 0;
  const _progs = new Map();
  let _pool = [];
  const _stats = { gpu: 0, cpu: 0, passes: 0, compiled: 0, lost: 0, reason: '' };

  function gl() {
    if (_dead) return null;
    if (_gl) return _gl;
    try {
      _cv = document.createElement('canvas');
      const o = { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, depth: false, stencil: false };
      _gl = _cv.getContext('webgl2', o); _two = !!_gl;
      if (!_gl) _gl = _cv.getContext('webgl', o);
      if (!_gl) { _cv = null; _dead = ++_fails > 2; _stats.reason = 'no WebGL context'; return null; }
      const g = _gl;
      _cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); _stats.lost++; reset(); }, false);
      _half = _two && !!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float'));
      _maxSize = g.getParameter(g.MAX_TEXTURE_SIZE) || 4096;
      _dot = (g.getParameter(g.ALIASED_POINT_SIZE_RANGE) || [1, 1])[1];
      const who = g.getExtension('WEBGL_debug_renderer_info');
      _soft = /swiftshader|llvmpipe|softpipe|basic render|software/i.test(String(g.getParameter(who ? who.UNMASKED_RENDERER_WEBGL : g.RENDERER) || ''));
      g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
      g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      g.disable(g.BLEND); g.disable(g.DITHER);
      _par = g.getExtension('KHR_parallel_shader_compile');
      _tex = texture(g);
      _tab = texture(g);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
      _quad = g.createBuffer();
      g.bindBuffer(g.ARRAY_BUFFER, _quad);
      g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
      _fbo = g.createFramebuffer();
      return g;
    } catch (e) { _dead = true; _stats.reason = String(e && e.message || e); return null; }
  }
  function reset() { _gl = null; _cv = null; _tex = null; _tab = null; _quad = null; _fbo = null; _par = null; _full = null; _progs.clear(); _pool = []; _sheets = []; _held.clear(); }

  function texture(g) {
    const t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    return t;
  }
  function take(g, w, h, hdr) {
    const f = hdr === 3 ? 2 : (hdr && _half ? 1 : 0), size = w * h * (4 << f);
    let e = _pool.find(x => !x.busy && x.w === w && x.h === h && x.f === f);
    if (!e) {
      let all = size; _pool.forEach(x => { all += x.size; });
      _pool.sort((a, b) => a.at - b.at);
      for (let i = 0; i < _pool.length && all > KEEP;) { const x = _pool[i]; if (x.busy) { i++; continue; } all -= x.size; g.deleteTexture(x.t); _pool.splice(i, 1); }
      const t = texture(g);
      for (let i = 0; i < 8 && g.getError(); i++) { }
      if (f === 2) {
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, w, h, 0, g.RGBA, g.FLOAT, null);
      } else if (f) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null);
      else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      if (g.getError()) { g.deleteTexture(t); throw new Error('no memory for a pass'); }
      g.bindFramebuffer(g.FRAMEBUFFER, _fbo);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
      if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) {
        g.deleteTexture(t);
        if (f === 1) { _half = false; if (hdr === 2) throw new Error('no half floats after all'); return take(g, w, h, 0); }
        throw new Error('framebuffer incomplete');
      }
      e = { t: t, w: w, h: h, f: f, size: size, busy: false, at: 0 };
      _pool.push(e);
    }
    e.busy = true; e.at = _run;
    return e;
  }
  function begin(g, key, vs, fs, names, places) {
    const make = (type, text) => { const s = g.createShader(type); g.shaderSource(s, text); g.compileShader(s); return s; };
    const prog = g.createProgram(), sh = make(g.FRAGMENT_SHADER, fs);
    g.attachShader(prog, make(g.VERTEX_SHADER, vs)); g.attachShader(prog, sh);
    g.bindAttribLocation(prog, 0, 'p');
    g.linkProgram(prog);
    const p = { prog: prog, sh: sh, names: names, places: places, done: false, bad: '', at: {}, u: {} };
    _progs.set(key, p); _stats.compiled++;
    return p;
  }
  function settled(g, p, ask) {
    if (p.done) return true;
    if (!p.bad) {
      if (ask && _par && !g.getProgramParameter(p.prog, _par.COMPLETION_STATUS_KHR)) return false;
      if (!g.getProgramParameter(p.prog, g.LINK_STATUS)) p.bad = 'fx shader: ' + (g.getShaderInfoLog(p.sh) || g.getProgramInfoLog(p.prog) || 'not linked');
    }
    if (p.bad) throw new Error(p.bad);
    p.places.forEach(n => { p.at[n] = g.getUniformLocation(p.prog, n); });
    p.names.forEach(n => { p.u[n] = g.getUniformLocation(p.prog, 'u_' + n); });
    return p.done = true;
  }
  function fragment(body, u, three) {
    return (three ? HEAD3 : HEAD) + '\n' + Object.keys(u).sort().map(n => 'uniform ' + (Array.isArray(u[n]) ? 'vec' + u[n].length : 'float') + ' u_' + n + ';').join('\n') + '\n' + body + '\n' + (three ? MAIN3 : MAIN);
  }
  function program(g, body, u, three) {
    const names = Object.keys(u).sort(), key = names.map(n => n + ':' + (Array.isArray(u[n]) ? u[n].length : 1)).join(',') + (three ? '\u001f3' : '\u001f') + body;
    return _progs.get(key) || begin(g, key, three ? VS3 : VS, fragment(body, u, three), names, ['src', 'prev', 'aux', 'tab', 'full', 'res', 'u_fmTab', 'u_fmFlip', 'u_fmEdge']);
  }
  function no(why) { _stats.cpu++; _stats.reason = why || ''; return null; }
  const _held = new Map(), QL_KEEP = { n: 6, px: 7e6 }, both = h => [h.now, h.ago].filter(Boolean);
  function tooMany(list) { let px = 0; return list.filter((e, i) => { px += e[1]; return i >= QL_KEEP.n || (i > 1 && px > QL_KEEP.px); }).map(e => e[0]); }
  const held = (name, ago) => { const h = name ? _held.get(name) : null; return (h && (ago ? h.ago : h.now)) || null; };
  const lent = L => { const e = held(L.was, L.ago), h = e && _held.get(L.was); if (!e) return {}; _held.delete(L.was); _held.set(L.was, h); return { was: e }; };
  function hold(g, name, e, L) {
    const h = _held.get(name) || { now: null, ago: null }, back = x => { if (x) { x.busy = x.kept = false; _pool.push(x); } };
    _pool.splice(_pool.indexOf(e), 1);
    if (!L.again) { back(h.ago); h.ago = L.one ? null : h.now; }
    if (L.again || L.one) back(h.now);
    h.now = e; _held.delete(name); _held.set(name, h);
    tooMany(Array.from(_held).reverse().map(q => [q[0], both(q[1]).reduce((n, x) => n + x.w * x.h, 0)])).forEach(k => { both(_held.get(k)).forEach(x => g.deleteTexture(x.t)); _held.delete(k); });
  }
  const holds = (name, w, h, ago) => { const e = held(name, ago); return !!e && e.w === w && e.h === h && !!_gl && !(_gl.isContextLost && _gl.isContextLost()); };
  const forget = () => { if (_gl && !(_gl.isContextLost && _gl.isContextLost())) _held.forEach(h => both(h).forEach(x => _gl.deleteTexture(x.t))); _held.clear(); };
  const QL_MIX = ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (u_k <= 0.0) return c;',
    '  vec3 e = vec3(0.0);',
    '  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = s + (vec2(float(i), float(j)) * 2.0 + 0.5) / full; e += fmSrc(o).rgb - fmAux(o).rgb; }',
    '  e = abs(e) / 9.0; return mix(c, fmAux(s), u_k * (1.0 - smoothstep(u_lo, u_hi, max(fmLum(e), 0.6 * max(e.r, max(e.g, e.b))))));',
    '}'].join('\n');
  const QL_RING = ['vec3 fmYcc(vec3 c){ float y = fmLum(c); return vec3(y, c.b - y, c.r - y); }',
    'vec4 fmPix(vec2 s){',
    '  vec4 c = fmPrev(s); vec3 m = fmYcc(c.rgb), t = m; float wl = 1.0, wc = 1.0; vec2 d = u_step / full;',
    '  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { if (i == 0 && j == 0) continue;',
    '    vec3 n = fmYcc(fmPrev(s + vec2(float(i), float(j)) * d).rgb), q = n - m; float g = i != 0 && j != 0 ? 0.25 : 0.5, e = q.x * q.x * u_sy;',
    '    float a = g * exp(-e) * u_luma, b = g * exp(-0.2 * e - dot(q.yz, q.yz) * u_sc); t += vec3(n.x * a, n.yz * b); wl += a; wc += b; }',
    '  float y = t.x / wl, r = y + t.z / wc, l = y + t.y / wc; return vec4(r, (y - 0.299 * r - 0.114 * l) / 0.587, l, c.a);',
    '}'].join('\n');
  const QL_SMALL = 'vec4 fmPix(vec2 s){ vec2 d = 1.0 / full; return 0.25 * (fmPrev(s - d) + fmPrev(s + d) + fmPrev(s + vec2(d.x, -d.y)) + fmPrev(s + vec2(-d.x, d.y))); }';
  const QL_WIDE = 'vec4 fmPix(vec2 s){ vec4 t = vec4(0.0); float w = 0.0; for (int i = -4; i <= 4; i++) { float f = float(i), g = exp(-f * f / 10.0); t += fmPrev(s + u_d * (f * 4.0) / full) * g; w += g; } return t / w; }';
  const QL_OUT = ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmAux(s); float a = fmSrc(s).a; if (a <= 0.0) return vec4(0.0); vec3 r = c.rgb;',
    '  if (u_fine > 0.0) {',
    '    vec2 d = u_near / full; float l = fmLum(r), n = 0.25 * l;',
    '    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { if (i == 0 && j == 0) continue; n += fmLum(fmAux(s + vec2(float(i), float(j)) * d).rgb) * (i != 0 && j != 0 ? 0.0625 : 0.125); }',
    '    float e = l - n; e *= smoothstep(u_gate, 3.0 * u_gate, abs(e));',
    '    float q = e * u_fine + (n - fmLum(fmPrev(s).rgb)) * u_wide * 4.0 * l * (1.0 - l); r += q / (1.0 + 4.0 * abs(q));',
    '  }',
    '  return vec4(min(clamp(r, 0.0, 1.0) * u_gain, vec3(a)), a);',
    '}'].join('\n');
  function qualityNumbers(o) {
    const g = o.grain, sy = (3 + 14 * g) / 255, sc = (6 + 34 * g) / 255;
    return { lo: (3 + 5 * g) / 255, hi: (10 + 14 * g) / 255, sy: 1 / (sy * sy), sc: 1 / (sc * sc), rings: [{ step: o.px, luma: 1 }, { step: 2 * o.px, luma: 1 }, { step: 4 * o.px, luma: 0.4 }],
      near: Math.max(0.7, 1.2 * o.px), gate: 3 / 255, fine: 1.6 * o.crisp, wide: 0.7 * o.crisp };
  }
  function quality(o) {
    const N = qualityNumbers(o), L = [];
    if (o.grain > 0) {
      L.push({ body: QL_MIX, u: { k: o.k, lo: N.lo, hi: N.hi }, aux: o.k > 0 ? 'was' : 'src', hdr: 1, hold: o.keep ? o.name : '' });
      N.rings.forEach(r => L.push({ body: QL_RING, u: { step: r.step, luma: r.luma, sy: N.sy, sc: N.sc }, hdr: 1 }));
      L[L.length - 1].as = 'clean';
    }
    if (o.crisp > 0) {
      L.push({ body: QL_SMALL, size: 0.25, hdr: 1, from: o.grain > 0 ? 'clean' : 'src' });
      [[1, 0], [0, 1]].forEach(d => L.push({ body: QL_WIDE, size: 0.25, hdr: 1, u: { d: [d[0] * o.px, d[1] * o.px] } }));
    }
    L.push({ body: QL_OUT, u: { fine: N.fine, wide: N.wide, near: N.near, gate: N.gate, gain: o.gain }, aux: o.grain > 0 ? 'clean' : 'src' });
    if (o.k > 0) { L.was = o.name; L.ago = !!o.again && !o.one; }
    L.again = !!o.again; L.one = !!o.one;
    return L;
  }
  function run(canvas, W, H, passes, soon) {
    if (FM._noGL) return no('disabled by FM._noGL');
    if (!canvas || !passes || !passes.length || !(W > 0) || !(H > 0)) return no('nothing to draw');
    let g = gl();
    if (g && g.isContextLost && g.isContextLost()) { reset(); g = gl(); }
    if (!g) return no(_stats.reason);
    let up = false;
    const lift = () => {
      if (up) return; up = true;
      if (_cv.width !== W || _cv.height !== H) { _cv.width = W; _cv.height = H; }
      g.activeTexture(g.TEXTURE0);
      g.bindTexture(g.TEXTURE_2D, _tex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, canvas);
      g.bindBuffer(g.ARRAY_BUFFER, _quad);
      g.enableVertexAttribArray(0);
      g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    };
    if (passes.late) {
      if (!_two) return no('needs WebGL2');
      if (Math.max(W, H, canvas.width || 0, canvas.height || 0) > _maxSize) return no('bigger than the chip takes');
      try {
        const all = !!deep(g), own = (passes.own || []).filter(P => all || P.to !== 'F').map(P => P.dots ? dotProgram(g, P) : P.over ? overProgram(g, P) : wholeProgram(g, P, P.from || 'ooo', P.to));
        if (soon && own.some(p => !settled(g, p, true))) return no('still compiling');
        passes = passes.late(canvas, all ? P => { lift(); return answer(g, W, H, P); } : null);
      } catch (e) { return no(String(e && e.message || e)); }
      if (!passes.length) return canvas;
      if (!passes.every(sound)) return no('a number that is none');
    }
    if (Math.max(W, H, canvas.width || 0, canvas.height || 0) > _maxSize || passes.some(p => p.dims && Math.max(p.dims[0], p.dims[1]) > _maxSize)) return no('bigger than the chip takes');
    if (!_half && passes.some(p => p.hdr === 2)) return no('needs half floats');
    if (!_two && passes.some(p => p.three || p.tab)) return no('needs WebGL2');
    const kept = lent(passes); let over = null;
    try {
      const progs = passes.whole ? planWhole(g, W, H, passes) : passes.map(ps => program(g, ps.body, ps.u || {}, ps.three));
      if (soon && progs.some(p => !settled(g, p, true))) return no('still compiling');
      progs.forEach(p => settled(g, p)); _run++;
      lift();
      if (passes.whole) drawWhole(g, W, H, passes, progs);
      let before = null;
      const read = n => (n === 'src' || !kept[n]) ? _tex : kept[n].t;
      for (let i = 0; i < passes.length && !passes.whole; i++) {
        const ps = passes[i], u = ps.u || {}, last = i === passes.length - 1, k = ps.size || 1;
        const w = last ? W : (ps.dims ? ps.dims[0] : Math.max(1, Math.round(W * k))), h = last ? H : (ps.dims ? ps.dims[1] : Math.max(1, Math.round(H * k)));
        const p = progs[i];
        const out = last ? null : take(g, w, h, ps.hdr);
        g.bindFramebuffer(g.FRAMEBUFFER, last ? null : _fbo);
        if (!last) g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, out.t, 0);
        g.useProgram(p.prog);
        g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, ps.from ? read(ps.from) : (before ? before.t : _tex));
        g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, ps.aux ? read(ps.aux) : _tex);
        g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, ps.tab ? _tab : _tex);
        if (ps.tab) {
          g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
          g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, ps.tab.w, ps.tab.h, 0, g.RGBA, g.FLOAT, ps.tab.data);
          g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          g.uniform2f(p.at.u_fmTab, ps.tab.w, ps.tab.h);
        }
        g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, _tex);
        g.uniform1i(p.at.src, 0); g.uniform1i(p.at.prev, 1); g.uniform1i(p.at.aux, 2); g.uniform1i(p.at.tab, 3);
        g.uniform2f(p.at.full, W, H); g.uniform2f(p.at.res, w, h);
        g.uniform1f(p.at.u_fmFlip, last ? 1 : 0); g.uniform1f(p.at.u_fmEdge, ps.edge || 0);
        for (let n = 0; n < p.names.length; n++) {
          const v = u[p.names[n]], at = p.u[p.names[n]];
          if (Array.isArray(v)) { if (v.length === 2) g.uniform2f(at, v[0], v[1]); else if (v.length === 3) g.uniform3f(at, v[0], v[1], v[2]); else g.uniform4f(at, v[0], v[1], v[2], v[3]); }
          else g.uniform1f(at, v === true ? 1 : (+v || 0));
        }
        g.viewport(0, 0, w, h);
        g.drawArrays(g.TRIANGLES, 0, 3);
        _stats.passes++;
        if (!last) {
          if (before && !before.kept) before.busy = false;
          out.kept = !!(ps.as || ps.hold); if (ps.hold) over = [ps.hold, out];
          if (ps.as) kept[ps.as] = out;
          before = out;
        }
      }
      if (over) hold(g, over[0], over[1], passes);
      if (g.isContextLost && g.isContextLost()) { reset(); return no('context lost'); }
      _stats.gpu++;
      return _cv;
    } catch (e) {
      return no(String(e && e.message || e));
    } finally {
      _pool.forEach(x => { x.busy = false; x.kept = false; });
      if (_gl) { try { _gl.bindFramebuffer(_gl.FRAMEBUFFER, null); } catch (_) {} }
    }
  }
  const LARGE = 4e6;
  let _full = null, _sheets = [];
  const whole = L => { L.whole = true; return L; };
  const countOf = v => typeof v === 'number' || typeof v === 'boolean' ? 1 : v.length;
  const wants = (n, k) => 'uniform ' + (k === 1 ? 'float u_' + n : k <= 4 ? 'vec' + k + ' u_' + n : 'vec4 u_' + n + '[' + k / 4 + ']') + ';';
  const READ_O = 'vec4 O(ivec2 q){ vec4 v = floor(texelFetch(fmO, clamp(q, ivec2(0), ivec2(W - 1, H - 1)), 0) * 255.0 + 0.5); return v.a > 0.0 ? vec4(floor(v.rgb * 255.0 / v.a + 0.5), v.a) : vec4(0.0); }',
    READ_T = 'vec4 T(ivec2 c){ return texelFetch(fmT, c, 0); }', IS_ON = 'bool on(ivec2 q){ return q.x >= 0 && q.y >= 0 && q.x < W && q.y < H; }';
  function deep(g) {
    if (_full != null) return _full;
    if (!g.getExtension('EXT_color_buffer_float')) return _full = false;
    const t = texture(g); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, 4, 4, 0, g.RGBA, g.FLOAT, null);
    g.bindFramebuffer(g.FRAMEBUFFER, _fbo); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
    _full = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE;
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, null, 0); g.deleteTexture(t);
    return _full;
  }
  function sheet(g, T) {
    let e = _sheets.find(o => o.data === T.data);
    if (!e) { if (_sheets.length > 5) { _sheets.sort((a, b) => a.at - b.at); g.deleteTexture(_sheets.shift().t); } _sheets.push(e = { t: null, data: T.data, size: 0 }); }
    e.at = _run;
    if (!e.t) { e.t = texture(g); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST); } else g.bindTexture(g.TEXTURE_2D, e.t);
    if (T.sig && e.sig === T.sig && e.size === T.w * T.h * 16) return;
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, T.w, T.h, 0, g.RGBA, g.FLOAT, T.data); e.sig = T.sig; e.size = T.w * T.h * 16;
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }
  function wholeProgram(g, P, from, to) {
    const u = P.u || {}, names = Object.keys(u).sort(), key = ['whole', from, to, names.map(n => n + ':' + countOf(u[n])).join(','), P.body].join('\u001f');
    if (_progs.has(key)) return _progs.get(key);
    const read = (n, k) => 'vec4 ' + n + '(ivec2 q){ ' + (from[k] === 'o' ? 'return O(q);' : 'vec4 v = texelFetch(fm' + n + ', clamp(q, ivec2(-fmPad[' + k + ']), fmEnd[' + k + '] + fmPad[' + k + ']) + fmPad[' + k + '], 0); return ' + (from[k] === 'b' ? 'floor(v * 255.0 + 0.5)' : 'v') + ';') + ' }';
    const fs = ['#version 300 es', 'precision highp float; precision highp int; precision highp sampler2D;',
      'uniform sampler2D fmO, fmS, fmA, fmB, fmT; uniform int W, H; uniform ivec4 fmPad; uniform ivec2 fmEnd[3]; out vec4 fmInk0;'].concat(
      names.map(n => wants(n, countOf(u[n]))), [
        READ_O, read('S', 0), read('A', 1), read('B', 2), READ_T, IS_ON,
        'float luma(vec3 c){ return c.r * 0.299 + c.g * 0.587 + c.b * 0.114; }',
        P.body,
        'void main(){ ivec2 q = ivec2(gl_FragCoord.xy) - fmPad.w; ' + (to === 'L' ? 'q.y = H - 1 - q.y; ' : '') + 'vec4 v = fm(q); ' +
          (to === 'F' ? 'fmInk0 = v;' : 'v = roundEven(clamp(v, 0.0, 255.0)) / 255.0; fmInk0 = ' + (to === 'L' ? 'vec4(v.rgb * v.a, v.a);' : 'v;')) + ' }']).join('\n');
    return begin(g, key, VS3, fs, names, ['W', 'H', 'fmPad', 'fmEnd', 'fmO', 'fmS', 'fmA', 'fmB', 'fmT']);
  }
  function overProgram(g, P) {
    const u = P.u || {}, names = Object.keys(u).sort(), key = ['over', names.map(n => n + ':' + countOf(u[n])).join(','), P.body].join('\u001f');
    if (_progs.has(key)) return _progs.get(key);
    const head = ['#version 300 es', 'precision highp float; precision highp int; precision highp sampler2D;', 'uniform sampler2D fmO, fmT; uniform int W, H;'].concat(names.map(n => wants(n, countOf(u[n]))), [READ_O, READ_T, IS_ON, P.body]);
    return begin(g, key, head.concat(['flat out int fmI;', 'void main(){ vec4 b = box(gl_InstanceID); vec2 p = vec2((gl_VertexID & 1) == 0 ? b.x : b.z, gl_VertexID < 2 ? b.y : b.w) / vec2(float(W), float(H)); fmI = gl_InstanceID; gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0); }']).join('\n'),
      head.concat(['flat in int fmI; out vec4 fmInk0;', 'void main(){ ivec2 q = ivec2(gl_FragCoord.xy); q.y = H - 1 - q.y; vec4 v = fm(q, fmI); fmInk0 = vec4(clamp(v.rgb, 0.0, 255.0) / 255.0 * v.a, v.a); }']).join('\n'), names, ['W', 'H', 'fmO', 'fmT']);
  }
  function dotProgram(g, P) {
    const u = P.u || {}, names = Object.keys(u).sort(), key = ['dots', names.map(n => n + ':' + countOf(u[n])).join(','), P.lay, P.body].join('\u001f');
    if (_progs.has(key)) return _progs.get(key);
    const head = ['#version 300 es', 'precision highp float; precision highp int; precision highp sampler2D;', 'uniform sampler2D fmO, fmS, fmA; uniform int W, H;'].concat(names.map(n => wants(n, countOf(u[n]))),
      [READ_O, 'vec4 S(ivec2 q){ return texelFetch(fmS, q, 0); } vec4 A(ivec2 q){ return texelFetch(fmA, q, 0); }', IS_ON]), carry = way => P.carry.map(c => 'flat ' + way + ' ' + c + ';').join(' ');
    return begin(g, key, head.concat([carry('out'), P.lay, 'void main(){ vec3 v = lay(gl_VertexID); gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; if (v.z > 0.0) { vec2 b = vec2(float(W), float(H)), p = clamp(v.xy, vec2(0.0), b) / b; gl_Position.xy = vec2(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0); gl_PointSize = 2.0 * v.z + 0.02; } }']).join('\n'),
      head.concat([carry('in'), 'out vec4 fmInk0;', P.body, 'void main(){ ivec2 q = ivec2(gl_FragCoord.xy); q.y = H - 1 - q.y; vec4 v = fm(q); fmInk0 = vec4(clamp(v.rgb, 0.0, 255.0) / 255.0 * v.a, v.a); }']).join('\n'), names, ['W', 'H', 'fmO', 'fmS', 'fmA']);
  }
  function numbers(g, u, p) {
    p.names.forEach(n => {
      const v = u[n], at = p.u[n], l = countOf(v); if (!at) return;
      if (l === 1) g.uniform1f(at, +v); else if (l === 2) g.uniform2fv(at, v); else if (l === 3) g.uniform3fv(at, v); else g.uniform4fv(at, v);
    });
  }
  function layOver(g, W, H, P, p) {
    g.useProgram(p.prog); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, _tex); g.uniform1i(p.at.fmO, 0); g.uniform1i(p.at.W, W); g.uniform1i(p.at.H, H); numbers(g, P.u || {}, p);
    if (P.dots) { g.uniform1i(p.at.fmS, 1); g.uniform1i(p.at.fmA, 2); } else { g.activeTexture(g.TEXTURE4); sheet(g, P.sheet); g.uniform1i(p.at.fmT, 4); }
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); if (P.dots) g.drawArrays(g.POINTS, 0, P.n); else g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, P.n); g.disable(g.BLEND); _stats.passes++;
  }
  let _told = null;
  function answer(g, W, H, P) {
    if (!sound(P)) throw new Error('a number that is none');
    if (Math.max(P.w, P.h, P.sheet ? P.sheet.h : 0) > _maxSize) throw new Error('bigger than the chip takes');
    const p = wholeProgram(g, P, 'ooo', 'F'), n = P.w * P.h * 4, to = take(g, P.w, P.h, 3); settled(g, p); if (!_told || _told.length < n) _told = new Float32Array(n);
    try {
      g.bindFramebuffer(g.FRAMEBUFFER, _fbo); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, to.t, 0);
      g.useProgram(p.prog);
      ['fmO', 'fmS', 'fmA', 'fmB'].forEach((k, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, _tex); g.uniform1i(p.at[k], i); });
      if (P.sheet) { g.activeTexture(g.TEXTURE4); sheet(g, P.sheet); g.uniform1i(p.at.fmT, 4); }
      g.uniform1i(p.at.W, W); g.uniform1i(p.at.H, H); g.uniform4i(p.at.fmPad, 0, 0, 0, 0); g.uniform2iv(p.at.fmEnd, [W - 1, H - 1, W - 1, H - 1, W - 1, H - 1]);
      numbers(g, P.u || {}, p);
      g.viewport(0, 0, P.w, P.h); g.drawArrays(g.TRIANGLES, 0, 3); _stats.passes++;
      g.readPixels(0, 0, P.w, P.h, g.RGBA, g.FLOAT, _told);
    } finally { to.busy = false; g.activeTexture(g.TEXTURE0); }
    return _told;
  }
  function planWhole(g, W, H, passes) {
    const end = passes.length - 1;
    if (!_two) throw new Error('needs WebGL2');
    const need = passes.need = passes.map((P, i) => [P.s == null ? i - 1 : P.s, P.a == null ? -1 : P.a, P.b == null ? -1 : P.b]);
    const kind = passes.kind = passes.map((P, i) => {
      if (i === end || !P.floats) return 0;
      if (P.floats !== 'full' && _half) return 1;
      if (!deep(g) || ((P.w || W) + 2 * (P.pad || 0)) * ((P.h || H) + 2 * (P.pad || 0)) >= LARGE) throw new Error('no fractions of 32 bits here');
      return 3;
    });
    const over = passes[end].over, tables = passes.concat(over || []).map(P => P.sheet).filter(Boolean);
    if (passes.some(P => Math.max(P.w || W, P.h || H) + 2 * (P.pad || 0) > _maxSize) || tables.some(T => T.h > _maxSize)) throw new Error('bigger than the chip takes');
    const progs = passes.map((P, i) => wholeProgram(g, P, need[i].map(n => n < 0 ? 'o' : (kind[n] ? 'f' : 'b')).join(''), i === end ? 'L' : (kind[i] ? 'F' : 'B')));
    if (over) progs.push((over.dots ? dotProgram : overProgram)(g, over)); return progs;
  }

  function drawWhole(g, W, H, passes, progs) {
    const end = passes.length - 1, need = passes.need, out = [], own = { t: _tex, pad: 0, w: W, h: H };
    const until = passes.map((_, i) => { let l = i; need.forEach((n, k) => { if (k > i && n.indexOf(i) >= 0) l = k; }); return l; });
    for (let i = 0; i <= end; i++) {
      const P = passes[i], p = progs[i], last = i === end, pad = last ? 0 : P.pad || 0, ew = last ? W : P.w || W, eh = last ? H : P.h || H, w = ew + 2 * pad, h = eh + 2 * pad;
      const from = need[i].map(n => n < 0 ? own : out[n]), to = last ? null : take(g, w, h, passes.kind[i] === 1 ? 2 : passes.kind[i]);
      out.push(to && { e: to, t: to.t, pad: pad, w: ew, h: eh });
      g.bindFramebuffer(g.FRAMEBUFFER, last ? null : _fbo);
      if (to) g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, to.t, 0);
      g.useProgram(p.prog);
      [own].concat(from).forEach((f, k) => { g.activeTexture(g.TEXTURE0 + k); g.bindTexture(g.TEXTURE_2D, f.t); g.uniform1i(p.at[['fmO', 'fmS', 'fmA', 'fmB'][k]], k); });
      if (P.sheet) { g.activeTexture(g.TEXTURE4); sheet(g, P.sheet); g.uniform1i(p.at.fmT, 4); }
      g.uniform1i(p.at.W, W); g.uniform1i(p.at.H, H); g.uniform4i(p.at.fmPad, from[0].pad, from[1].pad, from[2].pad, pad);
      g.uniform2iv(p.at.fmEnd, [from[0].w - 1, from[0].h - 1, from[1].w - 1, from[1].h - 1, from[2].w - 1, from[2].h - 1]);
      numbers(g, P.u || {}, p);
      g.viewport(0, 0, w, h); g.drawArrays(g.TRIANGLES, 0, 3); _stats.passes++;
      for (let k = 0; k < i; k++) if (until[k] === i) out[k].e.busy = false;
    }
    if (passes[end].over && passes[end].over.n > 0) layOver(g, W, H, passes[end].over, progs[end + 1]);
    g.activeTexture(g.TEXTURE0);
  }
  function pathBody(kind, max) {
    return ['vec4 fmPix(vec2 s){',
      '  vec2 q = s * full; vec4 A = vec4(0.0); float S = 0.0;',
      '  for (int k = 0; k < 6; k++) {',
      '    float u = u_a + float(k) * u_d, w = exp(-u_fall * float(k));',
      kind === 'zoom' ? '    vec2 t = u_c + (q - u_c) * exp(u);'
        : kind === 'spin' ? '    float c = cos(u), n = sin(u); vec2 r = q - u_c, t = u_c + vec2(r.x * c - r.y * n, r.x * n + r.y * c);'
        : '    vec2 t = q + u_dir * u;',
      max ? '    A = max(A, fmPrev(t / full) * w); S = 1.0;' : '    A += fmPrev(t / full) * w; S += w;',
      '  }',
      '  return A / S;',
      '}'].join('\n');
  }
  const PATHS = {};
  function path(kind, o, a, b) {
    const body = PATHS[kind + (o.max ? '!' : '')] || (PATHS[kind + (o.max ? '!' : '')] = pathBody(kind, o.max));
    const d = (b - a) / 215, L = [];
    for (let l = 0, m = 1; l < 3; l++, m *= 6) {
      const u = { a: a * 5 * m / 215, d: d * m, fall: (o.fall || 0) * m / 215 };
      if (kind === 'slide') u.dir = o.dir; else u.c = o.c;
      const ps = { body: body, u: u, edge: o.edge || 0, size: o.size, hdr: o.hdr };
      if (l === 0 && o.from) ps.from = o.from;
      if (l === 2 && o.as) ps.as = o.as;
      L.push(ps);
    }
    return L;
  }
  const LIGHT = ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmPrev(s); float L = fmLum(fmPlain(c));',
    '  return c * smoothstep(u_thr - u_knee, u_thr + u_knee, L);',
    '}'].join('\n');
  const ADD_LIGHT = ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s);',
    '  vec3 l = vec3(1.0) - exp(-(fmPrev(s).rgb + fmAux(s).rgb * u_two) * u_gain * u_tint);',
    '  float g = max(l.r, max(l.g, l.b));',
    '  return vec4(c.rgb + l * (vec3(1.0) - c.rgb), c.a + (1.0 - c.a) * g);',
    '}'].join('\n');
  const CLEAR = ['vec4 fmPix(vec2 s){',
    '  float r = distance(s * full, u_c);',
    '  return mix(fmSrc(s), fmPrev(s), smoothstep(0.6 * u_r, u_r, r));',
    '}'].join('\n');
  const SHADOW = ['vec4 fmPix(vec2 s){',
    '  float h = fmPrev(s).a * u_op; vec4 c = fmSrc(s) * (1.0 - u_only);',
    '  return c + (1.0 - c.a) * h * vec4(u_col, 1.0);',
    '}'].join('\n');
  const GAUSS = ['vec4 fmPix(vec2 s){',
    '  vec4 A = fmPrev(s); float S = 1.0;',
    '  for (int i = 0; i < 12; i++) {',
    '    float k = float(i) * 2.0 + 1.0; if (k > u_reach) break;',
    '    float w0 = exp(-k * k * u_e), w1 = exp(-(k + 1.0) * (k + 1.0) * u_e), w = w0 + w1;',
    '    vec2 o = u_dir * (k + w1 / w) / res;',
    '    A += (fmPrev(s + o) + fmPrev(s - o)) * w; S += 2.0 * w;',
    '  }',
    '  return A / S;',
    '}'].join('\n');
  const COPY = 'vec4 fmPix(vec2 s){ return fmPrev(s); }';
  const HALVE = ['vec4 fmPix(vec2 s){',
    '  vec2 o = 0.5 / res;',
    '  return (fmPrev(s - o) + fmPrev(s + vec2(o.x, -o.y)) + fmPrev(s + vec2(-o.x, o.y)) + fmPrev(s + o)) * 0.25;',
    '}'].join('\n');
  function gauss(sigma, o) {
    o = o || {};
    const L = []; let size = o.size || 1, sg = sigma * size;
    while (sg > 6 && size > 0.07) { size /= 2; sg /= 2; L.push({ body: HALVE, u: {}, size: size, hdr: o.hdr, edge: o.edge || 0 }); }
    const e = 1 / (2 * sg * sg), reach = Math.min(24, Math.ceil(sg * 3));
    L.push({ body: GAUSS, u: { dir: [1, 0], e: e, reach: reach }, size: size, hdr: o.hdr, edge: o.edge || 0 });
    L.push({ body: GAUSS, u: { dir: [0, 1], e: e, reach: reach }, size: size, hdr: o.hdr, edge: o.edge || 0, as: o.as });
    if (o.from) L[0].from = o.from;
    return { passes: L, size: size };
  }
  const cl = (v, a, b) => v < a ? a : (v > b ? b : v);
  const rgb = c => c ? FM._hexToRGB(c).map(v => v / 255) : [1, 1, 1];
  const centre = (q, W, H) => [W * q('centerx', 50) / 100, H * q('centery', 50) / 100];
  function clearing(q, L, W, H, c) {
    const v = cl(q('clear', 0), 0, 100);
    if (v > 0) L.push({ body: CLEAR, u: { c: c, r: v / 100 * Math.hypot(Math.max(c[0], W - c[0]), Math.max(c[1], H - c[1])) } });
    return L;
  }
  const RECIPES = {
    zoomblur: function (q, W, H) {
      const amt = cl(q('amount', 0.5), 0, 1), r = amt * 0.35 * 8 / 9, dir = Math.round(q('dir', 0)), c = centre(q, W, H);
      if (!(amt > 0)) return [];
      const a = dir === 1 ? 0 : Math.log(1 - (dir === 2 ? r / 2 : r)), b = dir === 1 ? Math.log(1 + r) : (dir === 2 ? Math.log(1 + r / 2) : 0);
      return clearing(q, path('zoom', { c: c }, a, b), W, H, c);
    },
    spinblur: function (q, W, H) {
      const amt = cl(q('amount', 0.5), 0, 1), sp = amt * 0.4, dir = Math.round(q('dir', 0)), c = centre(q, W, H);
      if (!(amt > 0)) return [];
      return clearing(q, path('spin', { c: c }, dir === 1 ? 0 : (dir === 2 ? -2 * sp : -sp), dir === 1 ? 2 * sp : (dir === 2 ? 0 : sp)), W, H, c);
    },
    spinstreaks: function (q, W, H) {
      const amt = cl(q('amount', 0.5), 0, 1), sp = amt * 0.5 * 1.3 * (Math.round(q('dir', 0)) === 1 ? 1 : -1), c = centre(q, W, H);
      if (!(amt > 0)) return [];
      const fall = cl(q('decay', 0.6), 0, 2) * 3.6, thr = cl(q('threshold', 0), 0, 100) / 100;
      if (!(thr > 0)) return path('spin', { c: c, fall: fall }, 0, sp);
      return [{ body: LIGHT, u: { thr: thr, knee: 0.08 }, size: 0.5, hdr: 1 }]
        .concat(path('spin', { c: c, fall: fall, size: 0.5, hdr: 1 }, 0, sp), [{ body: ADD_LIGHT, u: { two: 0, gain: 2.2, tint: [1, 1, 1] } }]);
    },
    linstreaks: function (q, W, H, ps, col) {
      const len = cl(q('length', 30), 0, 80 * ps) * 6, ang = q('angle', 90) * Math.PI / 180, dir = [Math.cos(ang), Math.sin(ang)];
      if (!(len > 0)) return [];
      const thr = cl(q('threshold', 0), 0, 100) / 100 || 0.7, both = Math.round(q('both', 0)) === 1;
      const L = [{ body: LIGHT, u: { thr: thr, knee: 0.14 }, size: 0.5, hdr: 1, as: 'light' }];
      const o = { fall: 2.6, size: 0.5, hdr: 1, edge: 0 };
      if (both) L.push.apply(L, path('slide', Object.assign({ dir: dir, from: 'light', as: 'one' }, o), 0, len));
      L.push.apply(L, path('slide', Object.assign({ dir: [-dir[0], -dir[1]], from: 'light' }, o), 0, len));
      L.push({ body: ADD_LIGHT, u: { two: both ? 1 : 0, gain: 1.8, tint: rgb(col('color', '#ffffff')) }, aux: both ? 'one' : 'light' });
      return L;
    },
    zoomstreaks: function (q, W, H, ps, col) {
      const amt = cl(q('amount', 0.5), 0, 1), c = centre(q, W, H), inward = Math.round(q('dir', 0)) === 1;
      if (!(amt > 0)) return [];
      const thr = cl(q('threshold', 0), 0, 100) / 100 || 0.7, len = 0.25 + 0.75 * amt;
      return [{ body: LIGHT, u: { thr: thr, knee: 0.15 }, size: 0.5, hdr: 1 }]
        .concat(path('zoom', { c: c, fall: 1.6, size: 0.5, hdr: 1, edge: 0 }, 0, inward ? len : -len),
          [{ body: ADD_LIGHT, u: { two: 0, gain: 2.2, tint: rgb(col('color', '#ffffff')) } }]);
    },
    radialshadow: function (q, W, H, ps, col) {
      const K = cl(q('reach', 40), 0, 100) / 100 * 0.9, only = Math.round(q('shadowonly', 0)) === 1, op = cl(q('opacity', 78), 0, 100) / 100;
      if ((!(K > 0) || !(op > 0)) && !only) return [];
      const c = [W * q('x', 50) / 100, H * q('y', 35) / 100], fade = cl(q('fade', 100), 0, 100) / 100;
      return path('zoom', { c: c, fall: 1.9 * fade, max: 1, edge: 0 }, 0, -Math.log(1 + K))
        .concat([{ body: SHADOW, u: { op: op, only: only ? 1 : 0, col: rgb(col('color', '#000000')) } }]);
    },
    lensblur: function (q, W, H, ps) {
      const ps0 = ps > 0 ? ps : 1, r = cl(q('radius', 10), 0, 120 * ps0), rp = r / ps0;
      if (!(rp > 0.3)) return [];
      const sides = [0, 6, 5, 4][Math.round(cl(q('blades', 0), 0, 3))], ratio = cl(q('ratio', 100), 50, 200) / 100;
      const grow = rp >= 60 ? rp * rp / 100 : 1 + (rp * rp / 100 - 1) * Math.max(0, (rp - 30) / 30);
      const thr = cl(q('threshold', 60), 0, 100) / 100, bloom = thr < 1 ? cl(q('bloom', 0), 0, 300) / 100 * grow : 0;
      const n = r > 44 ? 4 : (r > 14 ? 2 : 1), size = 1 / n, taps = r * size > 6 ? 96 : 40, L = [];
      const ap = { r: r, sides: sides, rot: q('rotation', 0) * Math.PI / 180, wide: ratio < 1 ? [ratio, 1] : [1, 1 / ratio] };
      if (bloom > 0) {
        L.push({ body: LENS_IN(n, 1), u: { thr: thr, bloom: bloom }, size: size, hdr: 1, as: 'weight' }, { body: LENS_IN(n, 0), u: { thr: thr, bloom: bloom }, size: size, hdr: 1, from: 'src' });
      } else if (n > 1) L.push({ body: LENS_IN(n, 0), u: { thr: 1, bloom: 0 }, size: size, hdr: 1 });
      L.push({ body: LENS(taps, bloom > 0), u: ap, size: size, hdr: 1, aux: bloom > 0 ? 'weight' : undefined });
      L.push({ body: LENS(12, false), u: Object.assign({}, ap, { r: r * 1.15 / Math.sqrt(taps) }), size: size, hdr: 1 });
      if (n > 1) L.push({ body: COPY, u: {} });
      return L;
    }
  };
  const LENSES = {};
  function LENS_IN(n, what) {
    return LENSES['in' + n + what] || (LENSES['in' + n + what] = ['vec4 fmPix(vec2 s){',
      '  vec4 A = vec4(0.0); float S = 0.0;',
      '  for (int j = 0; j < ' + n + '; j++) for (int i = 0; i < ' + n + '; i++) {',
      '    vec4 c = fmPrev(s + ((vec2(float(i), float(j)) + 0.5) / ' + n + '.0 - 0.5) / res);',
      '    float h = clamp((fmLum(fmPlain(c)) - u_thr) / max(1.0 - u_thr, 0.001), 0.0, 1.0), w = 1.0 + u_bloom * h * h * c.a;',
      '    A += c * w; S += w;',
      '  }',
      what ? '  return vec4(S / ' + (n * n) + '.0);' : '  return A / ' + (n * n) + '.0;',
      '}'].join('\n'));
  }
  function LENS(n, weighed) {
    const key = n + (weighed ? 'w' : '');
    return LENSES[key] || (LENSES[key] = ['vec4 fmPix(vec2 s){',
      '  vec2 q = s * full; vec4 A = vec4(0.0); float S = 0.0;',
      '  for (int i = 0; i < ' + n + '; i++) {',
      '    float th = float(i) * 2.39996323, m = sqrt((float(i) + 0.5) / ' + n + '.0);',
      '    vec2 o = vec2(cos(th), sin(th)) * m;',
      '    if (u_sides > 0.5) { float sec = 6.2831853 / u_sides, lo = mod(th - u_rot, sec) - sec * 0.5; o *= cos(sec * 0.5) / cos(lo); }',
      '    vec2 t = (q + o * u_wide * u_r) / full;',
      weighed ? '    A += fmPrev(t); S += fmAux(t).r;' : '    A += fmPrev(t); S += 1.0;',
      '  }',
      '  return A / S;',
      '}'].join('\n'));
  }
  const BLOOM_IN = ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); vec3 n = fmPlain(c); float L = fmLum(n) * 255.0, m;',
    '  if (u_kind > 0.5 && u_kind < 1.5) {',
    '    float e = max(L - u_thr, 0.0);',
    '    if (u_knee > 0.0 && abs(L - u_thr) < u_knee) { float v = L - u_thr + u_knee; e = v * v / (4.0 * u_knee); }',
    '    m = e * 1.55;',
    '  } else {',
    '    float w = u_knee > 0.0 ? smoothstep(u_thr - u_knee, u_thr + u_knee, L) : step(u_thr, L);',
    '    m = u_kind > 1.5 ? (255.0 - L) * (1.0 - w) : L * w;',
    '  }',
    '  if (c.a <= 0.0) m = 0.0;',
    '  m *= u_past > 0.5 ? c.a : 1.0;',
    '  return u_own > 0.5 ? vec4(L > 0.0 ? n * (m / L) : vec3(0.0), 1.0) : vec4(vec3(m / 255.0), 1.0);',
    '}'].join('\n');
  const BLOOM_OUT = ['float fmSoft(float s, float d){',
    '  if (s <= 0.5) return d - (1.0 - 2.0 * s) * d * (1.0 - d);',
    '  float g = d <= 0.25 ? ((16.0 * d - 12.0) * d + 4.0) * d : sqrt(d);',
    '  return d + (2.0 * s - 1.0) * (g - d);',
    '}',
    'vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); vec3 n = fmPlain(c), l = min(fmPrev(s).rgb * u_amt, vec3(1.0)), o; float g;',
    '  if (u_kind > 1.5) {',
    '    float D = l.r; g = D;',
    '    if (u_blend > 1.5) { float t = 0.5 * (1.0 - D); o = vec3(fmSoft(t, n.r), fmSoft(t, n.g), fmSoft(t, n.b)); }',
    '    else o = u_blend > 0.5 ? max(n - vec3(D), vec3(0.0)) : n * (1.0 - D);',
    '    l = vec3(0.0);',
    '  } else {',
    '    l *= u_col; g = max(l.r, max(l.g, l.b));',
    '    if (u_blend > 1.5) o = vec3(fmSoft(0.5 + l.r * 0.5, n.r), fmSoft(0.5 + l.g * 0.5, n.g), fmSoft(0.5 + l.b * 0.5, n.b));',
    '    else o = u_blend > 0.5 ? min(n + l, vec3(1.0)) : vec3(1.0) - (vec3(1.0) - n) * (vec3(1.0) - l);',
    '  }',
    '  if (u_past < 0.5) return vec4(o * c.a, c.a);',
    '  return vec4(o * c.a + (1.0 - c.a) * l, c.a + (1.0 - c.a) * g);',
    '}'].join('\n');
  function bloom(kind, amt, thr, R) {
    return function (q, W, H, ps, col, fm) {
      const a = cl(q('amount', amt), 0, 1); if (!(a > 0)) return [];
      const r = R(q, W, H, fm), own = kind < 2 && Math.round(q('from', 0)) === 1, past = Math.round(q('outside', 0)) === 1 ? 1 : 0, knee = cl(q('knee', 0), 0, 100) / 100 * 64;
      let e = q('threshold', thr); e = kind === 1 && e === 35 ? 90 : e / 100 * 255;
      if (!(knee > 0) && kind !== 1) { const g = 0.299 * e + 0.587 * e + 0.114 * e; e += (kind === 0 ? g > e : !(g < e)) ? -0.004 : 0.004; }
      const n = r >= 96 ? 4 : (r >= 24 ? 2 : 1), f = n > 1 ? fits(r, n) : r, L = [{ body: BLOOM_IN, u: { kind: kind, thr: e, knee: knee, own: own ? 1 : 0, past: past }, hdr: 2 }];
      for (let k = 2; k <= n; k *= 2) L.push({ body: COPY, u: {}, size: 1 / k, hdr: 2 });
      L.push.apply(L, box(f, f, Math.round(cl(q('passes', 1), 1, 3)), 1 / n, 2));
      L.push({ body: BLOOM_OUT, u: { kind: kind, amt: a, blend: Math.round(cl(q('blend', 0), 0, 2)), past: past, col: own ? [1, 1, 1] : rgb(col('color', '#ffffff')) } });
      return L;
    };
  }
  const pxR = d => q => Math.max(1, Math.round(q('radius', d)));
  const frR = (q, W, H, fm) => { const v = q('radius', 100), m = (fm || Math.min(W, H)) / 40; return v === 100 ? Math.max(4, Math.round(m)) : Math.max(1, Math.round(m * v / 100)); };
  RECIPES.lightglow = bloom(0, 0.6, 60, pxR(6));
  RECIPES.softglow = bloom(1, 0.6, 35, frR);
  RECIPES.darkglow = bloom(2, 0.6, 40, pxR(6));
  const SOFT = ['float fmSoft(float s, float d){',
    '  if (s <= 0.5) return d - (1.0 - 2.0 * s) * d * (1.0 - d);',
    '  float g = d <= 0.25 ? ((16.0 * d - 12.0) * d + 4.0) * d : sqrt(d);',
    '  return d + (2.0 * s - 1.0) * (g - d);',
    '}'].join('\n');
  const BOX = ['vec4 fmPix(vec2 s){',
    '  vec4 A = fmPrev(s);',
    '  for (int i = 0; i < 40; i++) {',
    '    float k = float(i) * 2.0 + 1.0; if (k > u_R) break;',
    '    float two = step(k + 1.0, u_R); vec2 o = u_dir * (k + 0.5 * two) / res;',
    '    A += (fmPrev(s + o) + fmPrev(s - o)) * (1.0 + two);',
    '  }',
    '  return A / (2.0 * u_R + 1.0);',
    '}'].join('\n');
  function box(rx, ry, n, size, hdr) {
    const L = [], one = (r, dir) => { if (r > 0) L.push({ body: BOX, u: { R: r, dir: dir }, size: size || 1, hdr: hdr || 1 }); };
    for (let i = 0; i < n; i++) { one(rx, [1, 0]); one(ry, [0, 1]); }
    return L;
  }
  const BOX_OVER = SOFT + '\n' + ['vec4 fmPix(vec2 s){',
    '  vec4 a = fmSrc(s), b = fmPrev(s), x = b; vec3 p = fmPlain(a), q = fmPlain(b), m;',
    '  if (u_blend > 0.5) {',
    '    if (u_blend > 1.5) m = vec3(fmSoft(q.r, p.r), fmSoft(q.g, p.g), fmSoft(q.b, p.b)); else m = q + p - q * p;',
    '    x = vec4((1.0 - a.a) * b.rgb + (1.0 - b.a) * a.rgb + a.a * b.a * m, b.a + a.a * (1.0 - b.a));',
    '  }',
    '  return mix(a, x, u_mix);',
    '}'].join('\n');
  RECIPES.boxblur = function (q) {
    const r = Math.min(40, Math.round(q('radius', 0))), m = cl(q('mix', 100), 0, 100) / 100, bl = Math.round(q('blend', 0));
    if (r < 1 || !(m > 0)) return [];
    const L = box(r, Math.round(r * cl(q('aspect', 100), 0, 200) / 100), Math.round(cl(q('passes', 1), 1, 4)));
    if (m < 1 || bl === 1 || bl === 2) L.push({ body: BOX_OVER, u: { mix: m, blend: bl === 1 || bl === 2 ? bl : 0 } }); else L.push({ body: COPY, u: {} });
    return L;
  };
  const TILT = ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (c.a <= 0.0) return vec4(0.0);',
    '  vec2 p = s * full - 0.5; float e;',
    '  if (u_radial > 0.5) e = distance(p, u_at); else e = abs((p.y - u_at.y) * u_turn.x - (p.x - u_at.x) * u_turn.y);',
    '  e = clamp((e / full.y - u_band) / u_soft, 0.0, 1.0);',
    '  vec3 o = mix(fmPlain(c), fmPlain(fmPrev(s)), e);',
    '  if (u_pop > 0.0) o = clamp((mix(vec3(fmLum(o)), o, 1.0 + 0.6 * u_pop) - 0.50196) * (1.0 + 0.25 * u_pop) + 0.50196, 0.0, 1.0);',
    '  return vec4(o * c.a, c.a);',
    '}'].join('\n');
  RECIPES.tiltshift = function (q, W, H, ps, col, frameMin, x) {
    const R = Math.max(1, Math.round(8 * cl(q('blur', 1), 0.25, 4) * (ps > 0 ? ps : 1))), a = q('angle', 0) * Math.PI / 180, round = Math.round(q('shape', 0)) === 1;
    return box(R, R, Math.round(cl(q('passes', 1), 1, 3))).concat([{ body: TILT, u: {
      radial: round ? 1 : 0, at: [round ? W * cl(q('cx', 0.5), 0, 1) : W / 2, H * cl(q('center', 0.5), 0, 1)], turn: [Math.cos(a), Math.sin(a)],
      band: cl(q('band', 0), 0, 50) / 200, soft: 0.05 + (1 - cl(q('softness', 0.5), 0, 1)) * 0.5, pop: cl(q('pop', 0), 0, 100) / 100 } }]);
  };
  const UNSHARP = ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (c.a <= 0.0) return vec4(0.0);',
    '  vec3 n = fmPlain(c), e = n - fmPlain(fmPrev(s)); float L = fmLum(e);',
    '  if (u_skip > 0.0 && abs(L) < u_skip) return c;',
    '  return vec4(clamp(n + mix(e, vec3(L), u_safe) * u_amt, 0.0, 1.0) * c.a, c.a);',
    '}'].join('\n');
  RECIPES.unsharpmask = function (q) {
    const a = cl(q('amount', 1.2), 0, 3), R = Math.round(cl(q('radius', 3), 1, 20)); if (!(a > 0)) return [];
    return box(R, R, 1).concat([{ body: UNSHARP, u: { amt: a, skip: cl(q('threshold', 0), 0, 64) / 255, safe: cl(q('coloursafe', 0), 0, 100) / 100 } }]);
  };
  const PX = 'vec4 fmPx(vec2 i){ return floor(texture2D(src, (clamp(i, vec2(0.0), full - 1.0) + 0.5) / full) * 255.0 + 0.5) / 255.0; }\n';
  const SPLIT = PX + ['vec4 fmAt(vec2 p){ return u_whole > 0.5 ? fmPx(floor(p + 0.5)) : fmSrc((p + 0.5) / full); }',
    'vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (c.a <= 0.0) return vec4(0.0);',
    '  vec2 p = s * full - 0.5, o = u_dir * u_amt;',
    '  if (u_radial > 0.0) {',
    '    vec2 r = p - u_c; float l = length(r); vec2 n = l > 0.0 ? r / l : vec2(0.0);',
    '    o = mix(u_dir, vec2(n.x * u_dir.x - n.y * u_dir.y, n.x * u_dir.y + n.y * u_dir.x), u_radial) * u_amt * mix(1.0, l * u_norm, u_radial);',
    '  }',
    '  vec4 ta = fmAt(p + o), tb = fmAt(p - o); if (u_fringe > 0.5 && ta.a + tb.a < 0.002) return c;',
    '  vec3 n0 = fmPlain(c), a = fmPlain(ta), b = fmPlain(tb), q;',
    '  if (u_fringe < 0.5) q = vec3(a.r, n0.g, b.b); else if (u_fringe < 1.5) q = vec3(b.r, a.g, b.b); else q = vec3(b.r, b.g, a.b);',
    '  return vec4(q * c.a, c.a);',
    '}'].join('\n');
  RECIPES.chromaticaberration = function (q, W, H) {
    const a = cl(q('amount', 8), 0, 30), g = q('angle', 0) * Math.PI / 180, c = centre(q, W, H), f = Math.round(q('fringe', 0)); if (!(a > 0)) return [];
    return [{ body: SPLIT, u: { amt: a, dir: [Math.cos(g), Math.sin(g)], radial: cl(q('radial', 0) / 100, 0, 1), c: c, fringe: f === 1 || f === 2 ? f : 0, whole: Math.round(q('smooth', 0)) === 1 ? 0 : 1,
      norm: 1 / Math.max(1, Math.hypot(Math.max(c[0], W - c[0]), Math.max(c[1], H - c[1]))) } }];
  };
  const fits = (r, n) => Math.max(1, Math.round((2 * r + 1) / (2 * n) - 0.5));
  const RIM = 'vec4 fmPix(vec2 s){ vec4 c = fmSrc(s), b = fmPrev(s); return b.a > 0.0 ? vec4(min(b.rgb / (u_clean > 0.5 ? b.a : 1.0), vec3(1.0)) * c.a, c.a) : c; }';
  const AS_IT_IS = 'vec4 fmPix(vec2 s){ vec4 c = fmSrc(s); return c.a > 0.002 ? vec4(fmPlain(c), 1.0) : vec4(0.0); }';
  RECIPES.innerblur = function (q) {
    const r = Math.floor(cl(q('radius', 8), 0, 30)); if (r < 1) return [];
    if (Math.round(q('bleed', 0)) === 1) return null;
    const clean = Math.round(q('edge', 0)) === 1;
    return (clean ? [] : [{ body: AS_IT_IS }]).concat(box(r, Math.round(r * cl(q('aspect', 100), 0, 200) / 100), Math.round(cl(q('passes', 1), 1, 4))), [{ body: RIM, u: { clean: clean ? 1 : 0 } }]);
  };

  const BUMP = PX + ['float fmHi(vec2 i){ return fmLum(fmPlain(fmPx(i))); }',
    'vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (c.a <= 0.0) return vec4(0.0);',
    '  vec2 p = floor(s * full), x = vec2(1.0, 0.0), y = vec2(0.0, 1.0);',
    '  vec3 n = normalize(vec3(fmHi(p - x) - fmHi(p + x), fmHi(p - y) - fmHi(p + y), u_deep));',
    '  float k = u_amt * 0.6 * max(dot(n, u_light), 0.0), g = u_shine > 0.0 ? u_shine * pow(max(dot(n, u_glint), 0.0), 64.0) : 0.0;',
    '  return vec4(clamp(fmPlain(c) * (vec3(u_amb) + k * u_col) + g * u_col, 0.0, 1.0) * c.a, c.a);',
    '}'].join('\n');
  RECIPES.bumpmap = function (q, W, H, ps, col) {
    const g = q('angle', 225) * Math.PI / 180, l = Math.sqrt(1.5), x = Math.cos(g) * Math.SQRT1_2 / l, y = Math.sin(g) * Math.SQRT1_2 / l, z = 1 / l, h = Math.hypot(x, y, z + 1);
    return [{ body: BUMP, u: { amt: cl(q('amount', 1.2), 0, 3), deep: 400 / cl(q('relief', 100), 10, 400), amb: cl(q('ambient', 50), 0, 100) / 100, shine: cl(q('shine', 0), 0, 100) / 100,
      light: [x, y, z], glint: [x / h, y / h, (z + 1) / h], col: rgb(col('color', '#ffffff')) } }];
  };
  const BAND = ['vec3 fmBand(vec3 n, vec2 p){',
    '  float h = fract(fmLum(n) * u_bands + (p.x + p.y) / u_wide + u_at) * 6.0;',
    '  return clamp(vec3(abs(h - 3.0) - 1.0, 2.0 - abs(h - 2.0), 2.0 - abs(h - 4.0)), 0.0, 1.0);',
    '}', ''].join('\n');
  const SLICK = BAND + ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (c.a <= 0.0) return vec4(0.0);',
    '  vec3 n = fmPlain(c); return vec4(mix(n, fmBand(n, floor(s * full)) * fmLum(n), u_amt) * c.a, c.a);',
    '}'].join('\n');
  const SLICK_IN = BAND + 'vec4 fmPix(vec2 s){ vec4 c = fmSrc(s); return c.a > 0.0 ? vec4(fmBand(fmPlain(c), floor(s * full)), 1.0) : vec4(0.0); }';
  const SLICK_OUT = ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s), b = fmPrev(s); if (c.a <= 0.0 || b.a <= 0.0001) return c;',
    '  vec3 n = fmPlain(c); return vec4(mix(n, b.rgb / b.a * fmLum(n), u_amt) * c.a, c.a);',
    '}'].join('\n');
  RECIPES.iridescence = function (q, W, H, ps, col, fm, x) {
    const a = cl(q('amount', 0.7), 0, 1); if (!(a > 0)) return [];
    const at = x.rate('speed', 0) + cl(q('motion', 0), 0, 100) / 100 * Math.sin(x.t * Math.PI / 2), b = Math.round(cl(q('blur', 0), 0, 60) * ps);
    const u = { bands: q('bands', 3), wide: 1.2 * Math.max(1, q('scale', 100)) * ps, at: at - Math.floor(at) };
    if (b < 1) return [{ body: SLICK, u: Object.assign({ amt: a }, u) }];
    const n = b >= 12 ? 2 : 1, L = [{ body: SLICK_IN, u: u, hdr: 1 }];
    if (n > 1) L.push({ body: COPY, u: {}, size: 1 / n, hdr: 1 });
    const r = n > 1 ? fits(b, n) : b;
    return L.concat(box(r, r, 2, 1 / n), [{ body: SLICK_OUT, u: { amt: a } }]);
  };
  const SOBEL = PX + ['vec2 fmHi(vec2 i){ vec4 c = fmPx(i); return vec2(fmLum(fmPlain(c)), c.a); }',
    'vec4 fmPix(vec2 s){',
    '  vec2 p = floor(s * full), x = vec2(1.0, 0.0), y = vec2(0.0, 1.0);',
    '  vec2 a = fmHi(p - x - y), b = fmHi(p - y), c = fmHi(p + x - y), d = fmHi(p - x), e = fmHi(p + x), f = fmHi(p - x + y), g = fmHi(p + y), h = fmHi(p + x + y);',
    '  vec2 v = (c + 2.0 * e + h) - (a + 2.0 * d + f), w = (f + 2.0 * g + h) - (a + 2.0 * b + c), m = sqrt(v * v + w * w);',
    '  return vec4(u_what < 0.5 ? m.y : (u_what < 1.5 ? m.x : max(m.x, m.y)));',
    '}'].join('\n');
  const NEON = ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); float g = fmPrev(s).r * u_amt; if (g <= 0.0 || c.a <= 0.0 && u_past < 0.5) return c;',
    '  vec3 n = vec3(1.0) - (vec3(1.0) - fmPlain(c)) * (vec3(1.0) - min(u_col * g, vec3(1.0)));',
    '  if (u_past < 0.5) return vec4(n * c.a, c.a);',
    '  g = min(g, 1.0); return vec4(n * c.a + (1.0 - c.a) * g * u_col, c.a + (1.0 - c.a) * g);',
    '}'].join('\n');
  RECIPES.edgeglow = function (q, W, H, ps, col, fm, x) {
    let a = cl(q('amount', 1.5), 0, 4), c = rgb(col('color', '#ffffff')); if (!(a > 0)) return [];
    const turn = x.rate('rainbow', 0), fl = q('flicker', 0), old = q('source', -1) < 0, what = old ? 1 : cl(Math.round(q('source', 0)), 0, 2);
    if (turn !== 0) c = FM._rainbow966(c.map(v => v * 255), turn).map(v => v / 255);
    if (fl > 0) { a *= FM._neonFlicker966(x.t, Math.min(100, fl) / 100, Math.round(q('seed', 0)) | 0); if (!(a > 0)) return []; }
    let r = q('radius', 3); if (!(r >= 1)) r = 3; r = Math.max(1, Math.round(Math.min(60, r) * ps));
    const n = old ? 1 : 3, part = Math.floor(r / n), L = [{ body: SOBEL, u: { what: what }, hdr: 2 }];
    if (part > 79) return null;
    for (let i = 0; i < n; i++) { const k = Math.max(1, part + (i < r - part * n ? 1 : 0)); L.push.apply(L, box(k, k, 1, 1, 2)); }
    return L.concat([{ body: NEON, u: { amt: a * ps, past: what === 1 ? 0 : 1, col: c } }]);
  };
  const TUBE = ['vec4 fmPix(vec2 s){',
    '  vec2 n = s * 2.0 - 1.0, u = n * (vec2(1.0) + u_bend * n.yx * n.yx);',
    '  if (abs(u.x) > 1.0 || abs(u.y) > 1.0) return vec4(0.0, 0.0, 0.0, fmSrc(s).a);',
    '  return fmSrc(u * 0.5 + 0.5);',
    '}'].join('\n');
  const SPILL = n => 'vec4 fmPix(vec2 s){ vec3 A = vec3(0.0); for (int j = 0; j < ' + n + '; j++) for (int i = 0; i < ' + n + '; i++) { vec3 n = fmPlain(fmPrev(s + (vec2(float(i), float(j)) - ' + (n / 2 - 0.5).toFixed(1) + ') / full)); A += n * n; } return vec4(A / ' + n * n + '.0, 1.0); }';
  const CRT = ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmAux(s); if (c.a <= 0.0) return vec4(0.0);',
    '  vec2 p = floor(s * full), g = fmCell(p, u_dot); vec3 n = fmPlain(c), k;',
    '  float row = fmRem(g.y, 2.0), h = fmRem(g.x, 3.0); bool gap = false;',
    '  if (u_mask > 0.5 && u_mask < 1.5) gap = fmRem(g.y + 2.0 * fmRem(fmCell(g, 3.0).x, 2.0), 4.0) > 2.5;',
    '  if (u_mask > 1.5) h = fmRem(g.x + 2.0 * row, 3.0);',
    '  k = gap ? vec3(u_dim) : (h < 0.5 ? vec3(1.0, u_dim, u_dim) : (h < 1.5 ? vec3(u_dim, 1.0, u_dim) : vec3(u_dim, u_dim, 1.0)));',
    '  if (row > 0.5) k *= u_line;',
    '  k += (vec3(1.0) - k) * u_glow * 0.85 * fmLum(n);',
    '  n *= k * (1.0 - u_dark * max(0.0, 2.0 * distance(p, full * 0.5) / length(full) - 0.4));',
    '  if (u_glow > 0.0) n += (vec3(1.0) - n) * fmPrev(s).rgb * u_glow * 0.8;',
    '  n *= u_beat;',
    '  if (u_roll > 0.0) { float d = p.y + 0.5 - u_bar; d -= full.y * floor(d / full.y + 0.5); if (abs(d) < full.y / 6.0) n *= 1.0 - u_roll * 0.35 * (1.0 + cos(18.8495559 * d / full.y)); }',
    '  return vec4(min(n, vec3(1.0)) * c.a, c.a);',
    '}'].join('\n');
  RECIPES.crt = function (q, W, H, ps, col, fm, x) {
    if (q('power', 1) < 1) return null;
    const a = cl(q('amount', 0), 0, 1), bend = cl(q('curve', 0), 0, 100), glow = cl(q('bloom', 0), 0, 1), fl = cl(q('flicker', 0), 0, 1), L = [];
    if (bend > 0) L.push({ body: TUBE, u: { bend: bend * 0.003 }, as: 'tube' });
    if (glow > 0) { const R = Math.max(1, Math.round(Math.min(W, H) * 0.015)), n = R >= 8 ? 2 : 1, r = n > 1 ? fits(R, n) : R; L.push({ body: SPILL(n), u: {}, size: 1 / n, hdr: 1 }); L.push.apply(L, box(r, r, 2, 1 / n)); }
    let beat = 1; if (fl > 0) { let h = Math.imul(Math.floor(x.t * 30), 2654435761); h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; beat = 1 - fl * 0.3 * (((h >>> 0) % 1000) / 1000); }
    const f = x.rate('rollspeed', 0.25, -2, 2);
    return L.concat([{ body: CRT, aux: bend > 0 ? 'tube' : 'src', u: { dot: Math.max(1, Math.round(q('scale', 1))), line: 1 - a * q('scanline', 0.45), dim: 1 - a * q('mask', 0.18), mask: Math.round(q('masktype', 0)),
      dark: a * cl(q('vignette', 0.55), 0, 1), glow: glow, beat: beat, roll: cl(q('roll', 0), 0, 1), bar: H * (1 - (f - Math.floor(f))) } }]);
  };
  const SUM = ['vec4 fmSum(vec2 cell, vec3 t){',
    '  vec2 o = floor(fmHome(cell, t) - u_far); vec4 A = vec4(0.0);',
    '  for (int j = 0; j < 176; j++) { if (float(j) > 2.0 * u_far + 1.0) break;',
    '    for (int i = 0; i < 176; i++) { if (float(i) > 2.0 * u_far + 1.0) break;',
    '      vec2 p = o + vec2(float(i), float(j)), e = abs(p + 0.5 - full * 0.5) - full * 0.5;',
    '      if (max(e.x, e.y) < 0.0) { vec2 w = abs(fmWhose(p, t) - cell); if (w.x + w.y < 0.5) A += fmPx(p); }',
    '  } }',
    '  return A.a > 0.0 ? vec4(A.rgb / A.a, 1.0) : vec4(0.0);',
    '}', ''].join('\n');
  const eight = n => Math.ceil(n / 8) * 8;
  const SCREEN = PX + ['vec2 fmBack(vec2 k, vec3 t){ return vec2(k.x * t.x - k.y * t.y, k.x * t.y + k.y * t.x); }',
    'vec2 fmOn(vec2 p, vec3 t){ return t.z > 0.5 ? vec2(p.x * t.x + p.y * t.y, p.y * t.x - p.x * t.y) : p; }',
    'vec2 fmWhose(vec2 p, vec3 t){ return fmCell(fmOn(p, t), u_size); }',
    'vec2 fmHome(vec2 c, vec3 t){ return fmBack((c + 0.5) * u_size, t); }', ''].join('\n');
  const DOT_SUMS = SCREEN + SUM + ['vec4 fmPix(vec2 s){',
    '  vec2 g = floor(s * res), b = step(res * 0.5, g + 0.5); if (u_four < 0.5) return fmSum(g - u_pa, u_ta);',
    '  vec3 t = b.y < 0.5 ? (b.x < 0.5 ? u_ta : u_tb) : (b.x < 0.5 ? u_tc : u_td); vec2 q = b.y < 0.5 ? (b.x < 0.5 ? u_pa : u_pb) : (b.x < 0.5 ? u_pc : u_pd);',
    '  return fmSum(g - q, t);',
    '}'].join('\n');
  const DOTS = SCREEN + [
    'vec4 fmDot(vec2 p, vec3 t, vec2 q, vec3 fb){',
    '  vec2 k = fmOn(p, t), f = fmWhose(p, t), m = (f + 0.5) * u_size, d = abs(k - m);',
    '  float far = u_shape < 0.5 ? length(d) : (u_shape < 1.5 ? max(d.x, d.y) : d.x + d.y);',
    '  if (u_avg < 0.5) { vec4 tc = fmPx(t.z > 0.5 ? floor(fmBack(m, t) + 0.5) : min(f * u_size + floor(u_size * 0.5), full - 1.0)); return vec4(tc.a <= 0.0 ? fb : fmPlain(tc), far); }',
    '  return vec4(fmPlain(fmPrev((f + q + 0.5) / u_dims)), far);',
    '}',
    'float fmInk(float tone, float far){',
    '  float R = tone * 0.5 * u_size * u_gain; if (u_soft <= 0.0) return far < R - 0.0005 ? 1.0 : 0.0;',
    '  float z = 2.0 * R / u_soft; return clamp((R - far) / u_soft + 0.5, 0.0, 1.0) * min(z, 1.0);',
    '}',
    'float fmMost(vec3 c){ return max(c.r, max(c.g, c.b)); }',
    'float fmLess(float m, float c){ return m > 0.0001 ? (m - c) / m : 0.0; }',
    'vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (c.a <= 0.0) return vec4(0.0);',
    '  vec2 p = floor(s * full); vec3 n0 = fmPlain(c), o = u_paper; vec4 d = fmDot(p, u_ta, u_pa, n0); float m;',
    '  if (u_mode < 1.5) o = mix(o, u_mode > 0.5 ? d.rgb : u_ink, fmInk(1.0 - fmLum(d.rgb), d.a));',
    '  else {',
    '    m = fmMost(d.rgb); o.r *= 1.0 - fmInk(fmLess(m, d.r), d.a);',
    '    d = fmDot(p, u_tb, u_pb, n0); m = fmMost(d.rgb); o.g *= 1.0 - fmInk(fmLess(m, d.g), d.a);',
    '    d = fmDot(p, u_tc, u_pc, n0); m = fmMost(d.rgb); o.b *= 1.0 - fmInk(fmLess(m, d.b), d.a);',
    '    d = fmDot(p, u_td, u_pd, n0); o *= 1.0 - fmInk(1.0 - fmMost(d.rgb), d.a);',
    '  }',
    '  return vec4(mix(n0, o, u_mix) * c.a, c.a);',
    '}'].join('\n');
  RECIPES.halftone = function (q, W, H, ps, col) {
    const size = Math.max(2, Math.round((q('size', 8) || 8) * ps)), g = q('angle', 0), aa = q('aa', 0), mode = Math.round(q('mode', 0)), avg = Math.round(q('sample', 0)) === 1, four = mode === 2;
    const turn = o => { const a = g + o, r = a * Math.PI / 180, on = ((a % 360) + 360) % 360 !== 0; return on ? [Math.cos(r), Math.sin(r), 1] : [1, 0, 0]; }, T = [turn(four ? 15 : 0), turn(75), turn(0), turn(45)], L = [];
    let P = T.map(() => [0, 0]), D = [1, 1];
    if (avg) {
      const R = T.slice(0, four ? 4 : 1).map(t => { const a = [], b = []; [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]].forEach(c => { a.push(Math.floor((c[0] * t[0] + c[1] * t[1]) / size)); b.push(Math.floor((c[1] * t[0] - c[0] * t[1]) / size)); });
        const x = Math.min.apply(null, a), y = Math.min.apply(null, b); return { x: x, y: y, w: Math.max.apply(null, a) - x + 1, h: Math.max.apply(null, b) - y + 1 }; });
      const w = eight(Math.max.apply(null, R.map(r => r.w))), h = eight(Math.max.apply(null, R.map(r => r.h)));
      P = T.map((t, i) => R[i] ? [(i % 2) * w - R[i].x, (i >> 1) * h - R[i].y] : [0, 0]); D = four ? [w * 2, h * 2] : [w, h];
    }
    const at = { size: size, ta: T[0], tb: T[1], tc: T[2], td: T[3], pa: P[0], pb: P[1], pc: P[2], pd: P[3] };
    if (avg) L.push({ body: DOT_SUMS, dims: D, hdr: 1, u: Object.assign({ four: four ? 1 : 0, far: size * 0.7072 + 1 }, at) });
    L.push({ body: DOTS, u: Object.assign({ gain: cl(q('gain', 1.45), 0.5, 2.5), shape: Math.round(q('shape', 0)), soft: aa > 0 ? Math.min(2, aa) * ps : 0, avg: avg ? 1 : 0, dims: D, mix: cl(q('mix', 1), 0, 1), mode: mode,
      ink: rgb(col('ink', '#000000')), paper: rgb(col('paper', '#ffffff')) }, at) });
    return L;
  };
  const TILES = PX + ['vec2 fmMid(vec2 c){ return vec2((c.x + 0.5 + 0.5 * fmRem(c.y, 2.0)) * u_size, (c.y + 0.5) * u_row); }',
    'vec2 fmHome(vec2 c, vec3 t){ vec2 e = fmMid(c) - full * 0.5; return full * 0.5 + vec2(e.x * t.x - e.y * t.y, e.x * t.y + e.y * t.x); }',
    'vec2 fmOn(vec2 p, vec3 t){ p -= full * 0.5; return full * 0.5 + vec2(p.x * t.x + p.y * t.y, p.y * t.x - p.x * t.y); }',
    'vec2 fmGuess(vec2 v){ float r = floor(v.y / u_row); return vec2(floor(v.x / u_size - 0.5 * fmRem(r, 2.0)), r); }',
    'vec2 fmWhose(vec2 p, vec3 t){',
    '  vec2 v = fmOn(p, t), g = fmGuess(v), at = g; float best = 1e9;',
    '  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 k = g + vec2(float(i), float(j)), e = v - fmMid(k); float d = dot(e, e); if (d < best) { best = d; at = k; } }',
    '  return at;',
    '}', ''].join('\n');
  const HEX_SUMS = TILES + SUM + 'vec4 fmPix(vec2 s){ return fmSum(floor(s * res) + u_low, u_turn); }';
  const HEX = TILES + ['vec4 fmPix(vec2 s){',
    '  vec2 p = floor(s * full), at = fmWhose(p, u_turn), m = fmMid(at), v = fmOn(p, u_turn);',
    '  vec4 t = fmPx(floor(fmHome(at, u_turn) + 0.5)); if (t.a <= 0.0) return vec4(0.0);',
    '  vec3 o = fmPlain(t);',
    '  if (u_avg > 0.5) { vec4 A = fmPrev((at - u_low + 0.5) / u_dims); if (A.a > 0.0) o = fmPlain(A); }',
    '  if (u_gap > 0.0 || u_shade > 0.0) {',
    '    vec2 g = fmGuess(v); float w = 1e9, best = dot(v - m, v - m);',
    '    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {',
    '      vec2 k = fmMid(g + vec2(float(i), float(j))), e = v - k; float l = distance(k, m);',
    '      if (l > 0.01) w = min(w, (dot(e, e) - best) / (2.0 * l));',
    '    }',
    '    if (w < u_gap) o = u_grout; else { float k = clamp(1.0 - (w - u_gap) / (0.25 * u_size), 0.0, 1.0); o *= 1.0 - u_shade * k * k; }',
    '  }',
    '  return vec4(o * t.a, t.a);',
    '}'].join('\n');
  RECIPES.hextiles = function (q, W, H, ps, col) {
    const size = Math.max(2, cl(q('size', 20), 4, 80) * ps), row = Math.max(1, size * 0.75), a = q('angle', 0), r = a * Math.PI / 180, on = ((a % 360) + 360) % 360 !== 0, avg = Math.round(q('sample', 0)) === 1, L = [];
    if (on && a % 90 === 0) return null;
    const t = on ? [Math.cos(r), Math.sin(r), 1] : [1, 0, 0]; let low = [0, 0], D = [1, 1];
    if (avg) {
      const u = [], v = []; [[0, 0], [W, 0], [0, H], [W, H]].forEach(c => { const x = c[0] - W / 2, y = c[1] - H / 2; u.push(W / 2 + x * t[0] + y * t[1]); v.push(H / 2 + y * t[0] - x * t[1]); });
      low = [Math.floor((Math.min.apply(null, u) - size / 2) / size) - 2, Math.floor(Math.min.apply(null, v) / row) - 2];
      D = [eight(Math.floor(Math.max.apply(null, u) / size) + 3 - low[0]), eight(Math.floor(Math.max.apply(null, v) / row) + 3 - low[1])];
      L.push({ body: HEX_SUMS, dims: D, hdr: 1, u: { size: size, row: row, turn: t, low: low, far: size * 0.5417 + 1 } });
    }
    L.push({ body: HEX, u: { size: size, row: row, turn: t, avg: avg ? 1 : 0, low: low, dims: D, gap: cl(q('gap', 0), 0, 40) / 200 * size, shade: cl(q('edge', 0), 0, 1), grout: rgb(col('color', '#000000')) } });
    return L;
  };
  const GHOSTS = [[1.35, 0.050, 0.45, 1.00, 0.85, 0.55], [1.75, 0.090, 0.34, 0.55, 1.00, 0.70], [0.62, 0.032, 0.52, 0.70, 0.80, 1.00], [2.10, 0.130, 0.26, 1.00, 0.70, 0.95],
    [1.12, 0.024, 0.58, 0.95, 1.00, 0.60], [0.40, 0.056, 0.34, 0.60, 0.90, 1.00], [2.45, 0.170, 0.20, 1.00, 0.80, 0.65], [1.95, 0.040, 0.44, 0.75, 0.65, 1.00]];
  const FLARE = ['vec3 fmGhost(vec2 p, vec3 g, vec3 tint){',
    '  vec2 r = p - u_at - (full * 0.5 - u_at) * g.x; float R = max(1.0, min(full.x, full.y) * g.y), d = length(r) / R;',
    '  if (u_six > 0.5) d = max(abs(dot(r, u_na)), max(abs(dot(r, u_nb)), abs(dot(r, u_nc)))) / R;',
    '  if (d >= 1.0) return vec3(0.0);',
    '  return u_col * clamp(vec3(1.0) - (vec3(1.0) - tint) * u_tint, 0.0, 1.0) * u_amt * g.z * (0.55 + 0.45 * d * d * d * d) * min((1.0 - d) / 0.18, 1.0);',
    '}',
    'vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (c.a <= 0.0) return vec4(0.0);',
    '  vec2 p = floor(s * full), d = p - u_at; float l = length(d), U = min(full.x, full.y);',
    '  vec3 a = u_col * (u_amt * exp(-l * l / (2.0 * u_core * u_core)));',
    '  if (u_rays > 0.5 && l > 0.5) {',
    '    float w = 6.28318531 / u_rays, g = atan(d.y, d.x) - u_rot; g -= floor(g / w + 0.5) * w;',
    '    a += u_ray * (u_amt * 0.58823529 * pow(max(cos(g), 0.0), u_thin) * exp(-l / (0.35 * length(full))));',
    '  }',
    GHOSTS.map((g, i) => '  if (u_ghosts > ' + (i + 0.5).toFixed(1) + ') a += fmGhost(p, vec3(' + g.slice(0, 3).map(v => v.toFixed(3)).join(', ') + '), vec3(' + g.slice(3).map(v => v.toFixed(2)).join(', ') + '));').join('\n'),
    '  if (u_halo > 0.0) { vec3 e = vec3(l) - U * 0.3 * vec3(1.04, 1.0, 0.96); float w = max(0.75, U * 0.016); a += u_col * u_halo * exp(-e * e / (2.0 * w * w)); }',
    '  if (u_long > 0.0) a += u_ray * u_long * (u_line.x * exp(-d.y * d.y / u_line.y) + u_line.z * exp(-d.y * d.y / u_line.w)) * exp(-abs(d.x) / max(1.0, full.x * 0.45));',
    '  return vec4(clamp(vec3(1.0) - (vec3(1.0) - fmPlain(c)) * (vec3(1.0) - a), 0.0, 1.0) * c.a, c.a);',
    '}'].join('\n');
  RECIPES.lensflare = function (q, W, H, ps, col) {
    const I = cl(q('intensity', 1), 0, 2), n = cl(Math.round(q('rays', 6)), 0, 16), rot = q('rotation', 0) * Math.PI / 180, U = Math.min(W, H), at = [W * cl(q('x', 0.3), 0, 1), H * cl(q('y', 0.3), 0, 1)];
    const nrm = k => [Math.cos(rot + k * Math.PI / 3) / 0.8660254, Math.sin(rot + k * Math.PI / 3) / 0.8660254], thin = (v, m) => v < m ? v / m : 1;
    const a = Math.max(0.7, U * 0.0035), b = Math.max(1.5, U * 0.02);
    return [{ body: FLARE, u: { at: at, amt: I, core: Math.max(1, W * 0.18 * cl(q('size', 100), 20, 400) / 100), rays: n, rot: rot, thin: n <= 6 ? 32 : 32 * n * n / 36, col: rgb(col('color', '#fff0d2')), ray: rgb(col('color2', '#fff0d2')),
      ghosts: cl(Math.round(q('ghosts', 0)), 0, 8), tint: cl(q('ghostcolor', 50), 0, 100) / 50, six: Math.round(q('ghostshape', 0)) === 1 ? 1 : 0, na: nrm(0), nb: nrm(1), nc: nrm(2),
      halo: cl(q('halo', 0), 0, 1) * I * 120 / 255 * thin(U * 0.016, 0.75), long: cl(q('streak', 0), 0, 1) * I, line: [190 / 255 * thin(U * 0.0035, 0.7), 2 * a * a, 55 / 255 * thin(U * 0.02, 1.5), 2 * b * b] } }];
  };
  const HASH = [
    'uint fmTrim(uint v, uint n){',
    '  if (n == 0u) return v; uint k = 1u << n, e = v & (k - 1u), h = k >> 1u; v -= e;',
    '  return e > h || e == h && (v & k) != 0u ? v + k : v;',
    '}',
    'uint fmTimes(uint a, uint m){',
    '  bool neg = a > 2147483647u; if (neg) a = 0u - a;',
    '  uint al = a & 65535u, ah = a >> 16u, ml = m & 65535u, mh = m >> 16u;',
    '  uint p = al * ml, q = al * mh + (p >> 16u), r = ah * ml + (q & 65535u);',
    '  uint lo = (r << 16u) | (p & 65535u), hi = ah * mh + (q >> 16u) + (r >> 16u);',
    '  if (hi > 2097151u) lo = fmTrim(lo, (floatBitsToUint(float(hi & ~(hi >> 1u))) >> 23u) - 147u);',
    '  return neg ? 0u - lo : lo;',
    '}',
    'uint fmDeal(uint h){ h = fmTimes(h ^ (h >> 13u), 1274126177u); return h ^ (h >> 16u); }',
    'uint fmLat(int x, int y){ return uint(x) * 374761393u + uint(y) * 668265263u; }',
    'uint fmWhole(vec2 v){ return uint(v.x) * 65536u + uint(v.y); }', ''].join('\n');
  const halves = v => { const u = ((v % 4294967296) + 4294967296) % 4294967296; return [Math.floor(u / 65536), u % 65536]; };
  const lost = v => Math.max(0, Math.floor(Math.log2(Math.max(1, Math.abs(v)))) - 52);
  const EASED = (C, T, K) => 'float ' + C + 'At(int x, int y, vec2 t' + T + '){ t = t * t * (3.0 - 2.0 * t); return mix(mix(' + C + '(x, y' + K + '), ' + C + '(x + 1, y' + K + '), t.x), mix(' + C + '(x, y + 1' + K + '), ' + C + '(x + 1, y + 1' + K + '), t.x), t.y); }\n';
  const LEAST = ['vec4 fmPix(vec2 s){',
    '  float m = fmPrev(s).a;',
    '  for (int i = 1; i <= 80; i++) { if (float(i) > u_R) break; vec2 o = u_dir * float(i) / res; m = min(m, min(fmPrev(s + o).a, fmPrev(s - o).a)); }',
    '  return vec4(m);',
    '}'].join('\n');
  const TORN = HASH + PX + 'float fmC(int x, int y, uint S, uint n){ return float(fmDeal(fmTrim(fmLat(x, y) + S, n))) / 4294967295.0; }\n' + EASED('fmC', ', uint S, uint n', ', S, n') + [
    'float fmField(vec2 f, float way){',
    '  float s = 0.5, w = 1.0;',
    '  for (int o = 0; o < 4; o++) {',
    '    if (float(o) >= u_layers) break;',
    '    vec2 i = floor(f), t = f - i; int x = int(i.x), y = int(i.y); vec4 a = fmTab(vec2(float(o), way));',
    '    float v = fmCAt(x, y, t, fmWhole(a.xy), uint(a.z)); if (u_part >= 0.0) { a = fmTab(vec2(float(o), way + 1.0)); v += (fmCAt(x, y, t, fmWhole(a.xy), uint(a.z)) - v) * u_part; }',
    '    s += (v - 0.5) * w; w *= 0.6; f *= 2.0;',
    '  }',
    '  return clamp(s, 0.0, 1.0);',
    '}',
    'vec4 fmPix(vec2 s){',
    '  vec2 p = floor(s * full), d = (vec2(fmField(p / u_scale, 0.0), fmField(p / u_scale, 2.0)) * 2.0 - 1.0) * u_amt;',
    '  p += sign(d) * floor(abs(d));',
    '  vec4 c = fmSrc(s), t = fmPx(p); float a = texture2D(prev, (clamp(p, vec2(0.0), full - 1.0) + 0.5) / full).a;',
    '  return vec4((c.a * 255.0 > 31.5 ? fmPlain(c) : fmPlain(t)) * a, a);',
    '}'].join('\n');
  RECIPES.roughenedges = function (q, W, H, ps, col, fm, x) {
    const a = cl(q('amount', 6), 0, 20) * ps, b = Math.round(cl(q('border', 0), 0, 20) * ps); if (!(a > 0) && !(b > 0)) return [];
    const sd = Math.round(cl(q('seed', 0), 0, 999)) * 101, z = x.rate('evolve', 0, 0, 5), i = Math.floor(z), f = z - i;
    const T = new Float32Array(64);
    for (let r = 0; r < 4; r++) for (let o = 0; o < 4; o++) { const S = ((r < 2 ? 11 : 29) + sd + o * 7 + (i + r % 2) * 1009) * 2147483647; T.set(halves(S).concat(lost(S)), (r * 4 + o) * 4); }
    return (b > 0 ? [{ body: LEAST, u: { R: b, dir: [1, 0] } }, { body: LEAST, u: { R: b, dir: [0, 1] } }] : [])
      .concat([{ body: TORN, three: 1, tab: { w: 4, h: 4, data: T }, u: { amt: a, scale: cl(q('scale', 10), 2, 40) * ps, layers: Math.round(cl(q('complexity', 1), 1, 4)), part: z > 0 ? f * f * (3 - 2 * f) : -1 } }]);
  };
  const FOG = HASH + 'float fmC(int x, int y, int z, uint n){ return float(fmDeal(z == 0 ? fmLat(x, y) : fmTrim(fmTimes(uint(x + z * 7919), 374761393u) + fmTimes(uint(y - z * 104729), 668265263u), n)) % 1000u) / 999.0; }\n' + EASED('fmC', ', int z, uint n', ', z, n') + [
    'vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (c.a <= 0.0) return vec4(0.0);',
    '  vec2 p = floor(s * full); if (u_ps < 1.0) p = (p + 0.5) / u_ps - 0.5; p += u_off;',
    '  float cell = u_cell, w = u_first, g = 0.0, k = 1.0;',
    '  for (int o = 0; o < 6; o++) {',
    '    if (float(o) >= u_layers) break;',
    '    vec2 i = floor(p / cell), t = p / cell - i; int x = int(i.x + u_far.x * k), y = int(i.y + u_far.y * k);',
    '    vec4 b = fmTab(vec2(float(o), 0.0)); int z = int(b.x); float v = fmCAt(x, y, t, z, uint(b.y));',
    '    if (b.w >= 0.0) v += (fmCAt(x, y, t, z + 1, uint(b.z)) - v) * b.w;',
    '    g += v * w; w *= 0.5; cell *= 0.5; k *= 2.0;',
    '  }',
    '  return vec4(mix(fmPlain(c), clamp(0.5 + (g - 0.5) * u_hard, 0.0, 1.0) * u_col, u_amt) * c.a, c.a);',
    '}'].join('\n');
  const SKY_IN = HASH + [
    'vec2 fmLean(int x, int y, uint S, uint n){ int h = int(fmImul(fmTrim(fmLat(x, y) + S, n)) & 7u); float d = 0.7071;',
    '  return h == 0 ? vec2(1.0, 0.0) : (h == 1 ? vec2(-1.0, 0.0) : (h == 2 ? vec2(0.0, 1.0) : (h == 3 ? vec2(0.0, -1.0) : (h == 4 ? vec2(d, d) : (h == 5 ? vec2(-d, d) : (h == 6 ? vec2(d, -d) : vec2(-d, -d))))))); }',
    'float fmBump(vec2 p, vec4 k){',
    '  vec2 i = floor(p), f = p - i, e = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); int x = int(i.x), y = int(i.y); uint S = fmWhole(k.xy), n = uint(k.z);',
    '  return mix(mix(dot(fmLean(x, y, S, n), f), dot(fmLean(x + 1, y, S, n), f - vec2(1.0, 0.0)), e.x), mix(dot(fmLean(x, y + 1, S, n), f - vec2(0.0, 1.0)), dot(fmLean(x + 1, y + 1, S, n), f - 1.0), e.x), e.y);',
    '}',
    'float fmField(vec2 p, float layers){',
    '  float s = 0.0, a = 0.5, f = 1.0, n = 0.0;',
    '  for (int o = 0; o < 8; o++) {',
    '    float k = float(o); if (k >= layers) break;',
    '    float c = cos(k * 0.6458), d = sin(k * 0.6458); vec2 g = vec2(p.x * c - p.y * d, p.x * d + p.y * c) * f + k * vec2(17.13, -31.71);',
    '    vec4 b = fmTab(vec2(k, 0.0)); float v = fmBump(g, b); if (b.w >= 0.0) v += (fmBump(g, fmTab(vec2(k, 1.0))) - v) * b.w;',
    '    s += v * a; n += a; a *= 0.5; f *= 2.03;',
    '  }',
    '  return 0.5 + (s / n) * u_hard;',
    '}',
    'vec4 fmPix(vec2 s){',
    '  vec2 p = floor(s * res) * u_step - u_shift; if (u_ps < 1.0) p = (p + 0.5) / u_ps - 0.5; p = (p + u_off) / u_cell;',
    '  float f = fmField(p, u_layers), d = clamp((f - u_from) / u_wide, 0.0, 1.0); d = d * d * (3.0 - 2.0 * d);',
    '  return vec4(d, d > 0.0 && u_shade > 0.0 ? clamp((fmField(p - vec2(0.0, 0.06), min(u_layers, 4.0)) - f) * 12.0, 0.0, 1.0) : 0.0, 0.0, 1.0);',
    '}'].join('\n').replace('vec2 fmLean', 'uint fmImul(uint h){ h = (h ^ (h >> 13u)) * 1274126177u; return h ^ (h >> 16u); }\nvec2 fmLean');
  const SKY = ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (c.a <= 0.0) return vec4(0.0);',
    '  vec2 f = fmPrev(((floor(s * full) + u_shift) / u_step + 0.5) / u_grid).rg; float k = u_shade * f.y;',
    '  return vec4(mix(fmPlain(c), u_col * (vec3(1.0) - vec3(0.42, 0.38, 0.26) * k), f.x * u_amt) * c.a, c.a);',
    '}'].join('\n');
  RECIPES.clouds = function (q, W, H, ps, col, fm, x) {
    const a = cl(q('amount', 0.6), 0, 1); if (!(a > 0)) return [];
    const P = ps > 0 && ps < 1 ? ps : 1, sc = Math.max(1, q('scale', 100)), D = Math.round(cl(q('detail', 3), 1, 6)), off = [x.rate('drift', 0), x.rate('drifty', 0)], z = x.rate('evolve', 0, 0, 5), hard = cl(q('contrast', 100), 0, 300) / 100, c = rgb(col('color', '#ffffff'));
    if (Math.round(q('look', 0)) !== 1) {
      const cell = 64 * sc / 100, far = off.map(v => Math.floor(v / cell));
      if (z * (0.5 + 0.5 * D) > 20000) return null;
      const T = new Float32Array(24), big = n => lost(n * (104729 * 668265263 - 7919 * 374761393));
      for (let o = 0; o < 6; o++) { const s = z * (1 + 0.5 * o), i = Math.floor(s), f = s - i; T.set([i, big(i), big(i + 1), z > 0 ? f * f * (3 - 2 * f) : -1], o * 4); }
      return [{ body: FOG, three: 1, tab: { w: 6, h: 1, data: T }, u: { amt: a, ps: P, cell: cell, off: [off[0] - far[0] * cell, off[1] - far[1] * cell], far: far, layers: D, first: D === 3 ? 0.5715 : Math.pow(2, D - 1) / (Math.pow(2, D) - 1), hard: hard, col: c } }];
    }
    const cover = cl(q('cover', 50), 0, 100) / 100, wide = 0.015 + cl(q('soft', 40), 0, 100) / 100 * 0.2, shade = cl(q('shade', 50), 0, 100) / 100;
    const u = 0.5 - cover, au = Math.abs(u), reach = 0.71 * Math.max(1, hard) + wide / 2 + 0.01, r = (au - 0.4) / 0.1;
    const th = au <= 0.4 ? 0.5 + u * 0.5 : 0.5 + Math.sign(u) * (0.2 + 0.05 * r + (reach - 0.25) * r * r * r);
    const sub = P < 0.75, st = sub ? Math.max(1, 2 * P) : 2, shift = sub ? 0.5 : 0, grid = [Math.max(1, Math.round(W / st)), Math.max(1, Math.round(H / st))];
    const T = new Float32Array(64);
    for (let o = 0; o < 8; o++) { const s = z * (1 + 0.5 * o), i = Math.floor(s), f = s - i; for (let r = 0; r < 2; r++) { const S = (o * 101 + (i + r) * 7919) * 1103515245; T.set(halves(S).concat(lost(S), z > 0 ? f * f * (3 - 2 * f) : -1), (r * 8 + o) * 4); } }
    return [{ body: SKY_IN, three: 1, tab: { w: 8, h: 2, data: T }, size: 1 / st, hdr: 1, u: { ps: P, step: st, shift: shift, off: off, cell: 160 * Math.max(0.01, sc) / 100, layers: cl(D + 2, 3, 8), hard: hard, from: th - wide / 2, wide: wide, shade: shade } },
      { body: SKY, u: { amt: a, step: st, shift: shift, grid: grid, shade: shade, col: c } }];
  };
  const ROCK_C = HASH + 'float fmC(int x, int y){ return float(fmDeal(fmLat(x, y) + fmWhole(u_seed))) / 4294967295.0; }\n' + EASED('fmC', '', '') +
    'float fmFold(vec2 p, vec4 o){ p += o.xy; vec2 i = floor(p); return 1.0 - abs(2.0 * fmCAt(int(i.x) + int(o.z), int(i.y) + int(o.w), p - i) - 1.0); }\n' +
    'float fmTone(float h){ if (u_sharp != 1.0) h = pow(max(h, 0.0), u_sharp); if (u_bands != 1.0) { h *= u_bands; h -= floor(h * 0.5) * 2.0; h = h <= 1.0 ? h : 2.0 - h; } return h; }\n';
  const ROCK_OUT = ['vec4 fmRock(vec4 c, float h, float light){',
    '  vec3 n = fmPlain(c), r = vec3(h);',
    '  if (u_mode > 0.5 && u_mode < 1.5) r = h * u_low; else if (u_mode > 1.5 && u_mode < 2.5) r = mix(u_low, u_high, h);',
    '  else if (u_mode > 2.5) r = clamp(vec3(abs(h * 6.0 - 3.0) - 1.0, 2.0 - abs(h * 6.0 - 2.0), 2.0 - abs(h * 6.0 - 4.0)), 0.0, 1.0) * (0.5 + 0.5 * h);',
    '  r *= light;',
    '  if (u_blend > 0.5 && u_blend < 1.5) r = n * r; else if (u_blend > 1.5 && u_blend < 2.5) r = 1.0 - (1.0 - n) * (1.0 - r);',
    '  else if (u_blend > 2.5) r = mix(2.0 * n * r, 1.0 - 2.0 * (1.0 - n) * (1.0 - r), step(vec3(0.50196), n));',
    '  return vec4(mix(n, clamp(r, 0.0, 1.0), u_amt) * c.a, c.a);',
    '}', ''].join('\n');
  const RIDGES = ROCK_C + ROCK_OUT + ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (c.a <= 0.0) return vec4(0.0); vec2 p = floor(s * full) / u_cell;',
    '  return fmRock(c, fmTone(0.5 * fmFold(p, u_oa) + 0.3 * fmFold(p * 2.0, u_ob) + 0.2 * fmFold(p * 4.0, u_oc)), 1.0);',
    '}'].join('\n');
  const STONE_IN = ROCK_C + ['vec4 fmPix(vec2 s){',
    '  vec2 p = floor(s * full); float h = 0.0, on = 1.0, r;',
    [['a', 0.4], ['b', 0.25], ['c', 0.17], ['d', 0.11], ['e', 0.07]].map((o, i) => { const k = 'u_t' + o[0], c = Math.cos(i * 0.6458).toFixed(9), n = Math.sin(i * 0.6458).toFixed(9);
      return '  r = fmFold(vec2(p.x * ' + c + ' - p.y * ' + n + ', p.x * ' + n + ' + p.y * ' + c + ') / ' + (i < 4 ? 'u_cells.' + 'xyzw'[i] : 'u_last') + ', ' + k + '); r *= r; h += ' + o[1].toFixed(2) + ' * r * on; on = min(r * 1.6, 1.0);'; }).join('\n'),
    '  return vec4(h);',
    '}'].join('\n');
  const STONE = 'float fmTone(float h){ if (u_sharp != 1.0) h = pow(max(h, 0.0), u_sharp); if (u_bands != 1.0) { h *= u_bands; h -= floor(h * 0.5) * 2.0; h = h <= 1.0 ? h : 2.0 - h; } return h; }\n' + ROCK_OUT + ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (c.a <= 0.0) return vec4(0.0);',
    '  float l = clamp((fmPrev(s - 1.0 / full).r - fmPrev(s + 1.0 / full).r) * u_steep, -0.45, 0.45);',
    '  return fmRock(c, fmTone(clamp(fmPrev(s).r * 1.6, 0.0, 1.0)), 0.88 - l);',
    '}'].join('\n');
  RECIPES.fractalridges = function (q, W, H, ps, col, fm, x) {
    const a = cl(q('amount', 0.6), 0, 1); if (!(a > 0)) return [];
    const sc = cl(q('scale', 48), 8, 120) * ps, ph = x.rate('speed', 0), dx = x.rate('driftX', 0) * ps, dy = x.rate('driftY', 0) * ps, seed = halves(Math.round(q('seed', 0)) * 1442695041);
    const sharp = q('sharpness', 1), part = (u, v) => { const i = Math.floor(u), j = Math.floor(v); return [u - i, v - j, i, j]; };
    const tone = { sharp: sharp > 0 ? Math.min(4, sharp) : 1, bands: cl(q('bands', 1), 1, 8) };
    const u = Object.assign({ amt: a, mode: Math.round(q('mode', 0)), blend: Math.round(q('blend', 0)), low: rgb(col('color', '#1b2a4a')), high: rgb(col('color2', '#ffb86c')) }, tone);
    if (Math.round(q('look', 0)) !== 1) {
      const o = (k, ex, ey) => part(dx / sc * k + ph * ex, dy / sc * k + ph * ey);
      return [{ body: RIDGES, three: 1, u: Object.assign({ cell: sc, seed: seed, oa: o(1, 0.9, -1.4), ob: o(2, -1.3, 0.8), oc: o(4, 1.7, 1.1) }, u) }];
    }
    const EX = [0.9, -1.3, 1.7, -2.1, 2.6], EY = [-1.4, 0.8, 1.1, 1.5, -1.9], C = EX.map((v, i) => Math.max(1.5, sc / Math.pow(2, i)));
    const t = EX.map((v, i) => { const c = Math.cos(i * 0.6458), n = Math.sin(i * 0.6458), X = dx / C[i], Y = dy / C[i]; return part(X * c - Y * n + v * ph + i * 13.7, X * n + Y * c + EY[i] * ph - i * 7.3); });
    return [{ body: STONE_IN, three: 1, hdr: 2, u: Object.assign({ seed: seed, cells: C.slice(0, 4), last: C[4], ta: t[0], tb: t[1], tc: t[2], td: t[3], te: t[4] }, tone) }, { body: STONE, u: Object.assign({ steep: 3 + sc / 10 }, u) }];
  };
  const CELLS = PX + ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (c.a <= 0.0) return vec4(0.0);',
    '  vec2 p = floor(s * full), g = fmCell(p, u_cell), at = vec2(0.0), me = vec2(0.0); float a = 1e18, b = 1e18;',
    '  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) {',
    '    vec2 k = g + vec2(float(i), float(j)), q = fmTab(k).xy; float d = dot(p - q, p - q);',
    '    if (d < a) { b = a; a = d; at = q; me = k; } else if (d < b) b = d;',
    '  }',
    '  vec3 o = fmPlain(c); float w = sqrt(b) - sqrt(a);',
    '  if (u_fill < 0.5) { vec4 t = fmPx(floor(at + 0.5)); if (t.a > 0.0) o = fmPlain(t); } else if (u_fill < 2.5) o = fmTab(me + vec2(0.0, u_fmTab.y * 0.5)).rgb;',
    '  if (u_edge > 0.0 && w < u_wall) o = mix(u_col, o, 1.0 - u_edge * (1.0 - w / u_wall));',
    '  return vec4(o * c.a, c.a);',
    '}'].join('\n');
  RECIPES.voronoi = function (q, W, H, ps, col, fm, x) {
    const fill = Math.round(q('fill', 0)); if (fill === 1) return null;
    const n = cl(Math.round(q('cells', 0) || 16), 4, 48), g = Math.max(6, W / n), sd = Math.round(cl(q('seed', 0), 0, 999)) * 17.17, jt = cl(q('jitter', 1), 0, 1), r = cl(q('motion', 0), 0, 1) * 0.34, T = 6.2831853, w = Math.max(0, x.rate('speed', 0, 0, 2)) * T;
    const h = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7 + sd) * 43758.5453; return v - Math.floor(v); };
    const gx = Math.ceil(W / g) + 2, gy = Math.ceil(H / g) + 2, D = new Float32Array(gx * gy * 8);
    for (let b = 0; b < gy; b++) for (let a = 0; a < gx; a++) {
      const i = a - 1, j = b - 1, k = (b * gx + a) * 4; let X = 0.5 + (h(i, j, 1) - 0.5) * jt, Y = 0.5 + (h(i, j, 2) - 0.5) * jt;
      if (r) { X += r * Math.cos(w + h(i, j, 3) * T); Y += r * Math.sin(w * 0.73 + h(i, j, 4) * T); }
      D[k] = (i + X) * g; D[k + 1] = (j + Y) * g;
      if (fill === 2) { const u = h(i, j, 5), S = 0.55 + 0.35 * h(i, j, 6), L = 0.4 + 0.25 * h(i, j, 7), Q = L < 0.5 ? L * (1 + S) : L + S - L * S, P = 2 * L - Q; for (let c = 0; c < 3; c++) { let t = u + (1 - c) / 3; t -= Math.floor(t); D[gx * gy * 4 + k + c] = t < 1 / 6 ? P + (Q - P) * 6 * t : (t < 0.5 ? Q : (t < 2 / 3 ? P + (Q - P) * (2 / 3 - t) * 6 : P)); } }
    }
    return [{ body: CELLS, tab: { w: gx, h: gy * 2, data: D }, u: { cell: g, fill: fill >= 0 && fill <= 3 ? fill : 0, edge: cl(q('edge', 0.35), 0, 1), wall: g * cl(q('wall', 8) / 100, 0.01, 0.4), col: rgb(col('color', '#000000')) } }];
  };
  const COMB = HASH + ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (c.a <= 0.0) return vec4(0.0);',
    '  vec2 p = floor(s * full) - full * 0.5; p = full * 0.5 + vec2(p.x * u_turn.x + p.y * u_turn.y, p.y * u_turn.x - p.x * u_turn.y);',
    '  float row = floor(p.y / (u_size * 0.8660254) + 0.5), a = 1e20, b = 1e20, l; vec2 me = vec2(0.0);',
    '  for (int j = -1; j <= 1; j++) {',
    '    float r = row + float(j), o = fmRem(r, 2.0) * u_size * 0.5, k = floor((p.x - o) / u_size + 0.5);',
    '    for (int i = -1; i <= 1; i++) { float d = distance(p, vec2((k + float(i)) * u_size + o, r * u_size * 0.8660254)); if (d < a) { b = a; a = d; me = vec2(k + float(i), r); } else if (d < b) b = d; }',
    '  }',
    '  l = clamp(1.0 - (b - a) / u_line, 0.0, 1.0) * u_amt;',
    '  if (u_fill > 0.0) { uint h = (uint(int(me.y)) * 73856093u) ^ (uint(int(me.x)) * 19349663u); h = (h ^ (h >> 13u)) * 1274126177u; h = h ^ (h >> 16u); l = 1.0 - (1.0 - l) * (1.0 - u_fill * u_amt * float(h) / 4294967296.0); }',
    '  return vec4(mix(fmPlain(c), u_col, l) * c.a, c.a);',
    '}'].join('\n');
  RECIPES.hexarray = function (q, W, H, ps, col) {
    const a = cl(q('opacity', 1), 0, 1), s = cl(q('size', 24), 8 * ps, 80 * ps), g = q('angle', 0), r = g * Math.PI / 180, on = ((g % 360) + 360) % 360 !== 0; if (!(a > 0)) return [];
    return [{ body: COMB, three: 1, u: { size: s, line: Math.max(1, s * cl(q('thickness', 0.12), 0.02, 0.5)), amt: a, turn: on ? [Math.cos(r), Math.sin(r)] : [1, 0], fill: cl(q('fill', 0), 0, 100) / 100, col: rgb(col('color', '#19d6c0')) } }];
  };
  const GRAIN = HASH + ['uint fmSlide(uint h, int n){ return h ^ uint(int(h) >> n); }',
    'vec3 fmGrain(vec2 p){',
    '  vec4 X = fmTab(vec2(p.x, 0.0)), Y = fmTab(vec2(p.y, 0.0)); vec2 i = floor(vec2(X.x, Y.z) + 0.5), d = vec2(X.y, Y.w); float q = 1.0;',
    '  if (u_disc > 0.5) { q = 1.0 - dot(d, d); if (q <= 0.0) return vec3(0.0); q *= 1.35; }',
    '  uint h = (uint(int(i.y)) * uint(u_row) + uint(int(i.x))) * 374761393u + fmWhole(u_roll);',
    '  h = fmSlide(fmTimes(fmSlide(h, 13), 1274126177u), 16);',
    '  uint a = fmSlide(fmTimes(h ^ 1542469173u, 2246822519u), 15), b = fmSlide(fmTimes(h ^ 668265263u, 3266489917u), 15);',
    '  return vec3((float(h & 1023u) / 1023.0 - 0.5) * q * u_gain, (vec2(float(a & 255u), float(b & 255u)) / 255.0 - 0.5) * u_tint);',
    '}', ''].join('\n');
  const GRAIN_LAY = ['vec4 fmLay(vec4 c, vec3 g){',
    '  vec3 n = fmPlain(c); float L = dot(n, vec3(0.2126, 0.7152, 0.0722)), m = 4.0 * L * (1.0 - L), k = u_amt * (m + (1.0 - m) * (u_dark * (1.0 - L) + u_light * L));',
    '  return vec4(clamp(n + (vec3(g.x) + vec3(g.y, -0.5 * (g.y + g.z), g.z)) * k, 0.0, 1.0) * c.a, c.a);',
    '}', ''].join('\n');
  const GRAIN_ONE = GRAIN + GRAIN_LAY + 'vec4 fmPix(vec2 s){ vec4 c = fmSrc(s); return c.a > 0.0 ? fmLay(c, fmGrain(floor(s * full))) : vec4(0.0); }';
  const GRAIN_IN = GRAIN + 'vec4 fmPix(vec2 s){ return vec4(fmGrain(floor(s * full)), 1.0); }';
  const GRAIN_OUT = GRAIN_LAY + 'vec4 fmPix(vec2 s){ vec4 c = fmSrc(s); return c.a > 0.0 ? fmLay(c, fmPrev(s).rgb) : vec4(0.0); }';
  const BOXF = ['vec4 fmPix(vec2 s){',
    '  vec4 A = fmPrev(s); float S = 1.0;',
    '  for (int i = 1; i <= 24; i++) { float k = float(i), w = clamp(u_r - k + 1.0, 0.0, 1.0); if (w <= 0.0) break; vec2 o = u_dir * k / res; A += (fmPrev(s + o) + fmPrev(s - o)) * w; S += 2.0 * w; }',
    '  return A / S;',
    '}'].join('\n');
  RECIPES.filmgrain = function (q, W, H, ps, col, fm, x) {
    const a = q('amount', 40) / 100 * 90 / 255; if (!(a > 0)) return [];
    const P = Math.max(1, q('size', 2)), S = ps > 0 && ps < 1 ? ps : 1, size = S === 1 ? P : Math.max(1, P * S), roundP = q('shape', 0) >= 0.5 && P > 1.2, disc = roundP && size > 1.2, soft = cl(q('soft', 0), 0, 100) / 100;
    if (S !== 1 && !FM._grainDiscRms) return null;
    let gain = S === 1 || !roundP ? 1 : FM._grainDiscRms(P) / (disc ? FM._grainDiscRms(size) : 1), tint = q('color', 15) / 100;
    if (soft > 0 && S !== 1) { const g = FM._grainBlurRms(P, soft * 0.5 * P, roundP) / FM._grainBlurRms(size, soft * 0.5 * size, disc); tint *= g / gain; gain = g; }
    const n = Math.max(W, H), T = new Float32Array(n * 4), inv = 1 / size, tab = { w: n, h: 1, data: T };
    for (let i = 0; i < n; i++) { const c = (i * inv) | 0; T[i * 4] = T[i * 4 + 2] = c; T[i * 4 + 1] = T[i * 4 + 3] = (i + 0.5 - (c * size + size / 2)) / (size / 2); }
    const deal = { disc: disc ? 1 : 0, row: Math.ceil(W / size) + 1, roll: halves(x.count('speed', 24, 0, 60) * 668265263 + (Math.round(q('seed', 0)) || 0) * 2654435761), gain: gain, tint: Math.max(0, tint) };
    const lay = { amt: a, dark: q('shadows', 35) / 100, light: q('highlights', 0) / 100 };
    if (!(soft > 0)) return [{ body: GRAIN_ONE, three: 1, tab: tab, u: Object.assign({}, deal, lay) }];
    const r = soft * 0.5 * size;
    return [{ body: GRAIN_IN, three: 1, tab: tab, u: deal, hdr: 2 }, { body: BOXF, u: { r: r, dir: [1, 0] }, hdr: 2 }, { body: BOXF, u: { r: r, dir: [0, 1] }, hdr: 2 }, { body: GRAIN_OUT, u: lay }];
  };
  const LAY = ['float fmSkin(vec3 c){',
    '  float x = max(c.r, max(c.g, c.b)), h = x - min(c.r, min(c.g, c.b)); if (h <= 0.0) return 0.0;',
    '  float u = 60.0 * (c.r >= x ? (c.g - c.b) / h : (c.g >= x ? (c.b - c.r) / h + 2.0 : (c.r - c.g) / h + 4.0)), k = h / x; if (u > 180.0) u -= 360.0;',
    '  u = max(-u, u - 40.0); if (u >= 20.0) return 0.0;',
    '  return (u > 0.0 ? 0.5 + 0.5 * cos(3.14159265 * u / 20.0) : 1.0) * clamp((k - 0.08) / 0.12, 0.0, 1.0) * clamp((0.9 - k) / 0.1, 0.0, 1.0) * clamp((x - 0.08) / 0.12, 0.0, 1.0);',
    '}',
    'vec4 fmPix(vec2 s){',
    '  vec4 a = fmSrc(s); vec3 n = fmPlain(a); float w = u_mix * (1.0 - u_skin * fmSkin(n)), L = fmLum(n);',
    '  if (u_range > 0.5) w *= u_range < 1.5 ? (1.0 - L) * (1.0 - L) : (u_range < 2.5 ? 1.0 - (2.0 * L - 1.0) * (2.0 * L - 1.0) : L * L);',
    '  return mix(a, fmPrev(s), w);',
    '}'].join('\n');
  const LAID = { lightglow: 1, softglow: 1, darkglow: 1, bumpmap: 1, iridescence: 1, unsharpmask: 1 };
  function laid(q, L) {
    const m = cl(q('mix', 100), 0, 100) / 100, k = cl(q('skin', 0), 0, 100) / 100, r = Math.round(q('range', 0)), on = r >= 1 && r <= 3 ? r : 0;
    if (!L || !L.length || (m >= 1 && !(k > 0) && !on)) return L;
    return m > 0 ? L.concat([{ body: LAY, u: { mix: m, skin: k, range: on } }]) : [];
  }
  const TWINS = {};
  const pick = (q, key) => Math.round(q(key, 0)) | 0;
  const ink = c => rgb(c).map(v => v * 255);
  const chTab = (n, most, fn) => { const T = new Float32Array(most * 4); for (let k = 0; k < n; k++) { const v = fn(k); for (let c = 0; c < v.length; c++) T[k * 4 + c] = v[c]; } return T; };
  const CH_WIN = 'vec4 fm(ivec2 q){ ivec2 e = ivec2(u_e); q += e * int(u_from); int n = int(u_n), st = int(u_st), m = int(u_left); vec4 s = vec4(0.0);' +
    ' for (int k = 0; k < n; k++) { ivec2 p = q + e * (k * st); if (u_zs < 0.5 || on(p)) s += S(p) * u_w; }' +
    ' for (int k = 0; k < m; k++) { ivec2 p = q + e * (n * st + k); if (u_za < 0.5 || on(p)) s += A(p); }' +
    ' return (s + u_add) / u_div; }';
  function chWin(out, src, n, from, down, o) {
    o = o || {}; const w1 = n > 20 ? Math.floor(Math.sqrt(n)) : n, w2 = Math.floor(n / w1), left = n - w1 * w2, e = down ? [0, 1] : [1, 0], zero = !!o.zero;
    if (w2 > 1) out.push({ s: src, body: CH_WIN, floats: o.floats || true, w: o.w, h: o.h, pad: (o.pad || 0) + Math.max(0, -from, from + (w2 - 1) * w1), u: { e: e, from: 0, n: w1, st: 1, w: 1, left: 0, zs: zero, za: false, add: 0, div: w1 } });
    out.push({ s: w2 > 1 ? out.length - 1 : src, a: left ? src : -1, body: CH_WIN, floats: o.floats, w: o.w, h: o.h, pad: o.pad, u: { e: e, from: from, n: w2 > 1 ? w2 : n, st: w2 > 1 ? w1 : 1, w: w2 > 1 ? w1 : 1, left: left, zs: w2 < 2 && zero, za: zero, add: o.add || 0, div: n } });
    return out.length - 1;
  }
  const chBox = (out, src, r, down, o) => chWin(out, src, 2 * r + 1, -r, down, o);
  let _tables = {};
  function chTable(key, n, sig, fill) {
    const h = Math.max(1, Math.ceil(n / 4096)); let e = _tables[key];
    if (!e || e.data.length < 4096 * h) e = _tables[key] = { data: new Float32Array(4096 * h), sig: null };
    if (e.sig !== sig) { fill(e.data); e.sig = sig; }
    return { w: 1024, h: h, data: e.data, sig: sig };
  }
  const CH_ONE = 'float one(int i){ vec4 v = T(ivec2((i >> 2) & 1023, i >> 12)); return v[i & 3]; }';
  const inLight = body => 'vec4 L(ivec2 q){ vec4 c = O(q); return vec4(roundEven(c.rgb * c.a / 255.0), c.a); }' + body.replace(/\bO\(/g, 'L(').replace('vec4 fm(ivec2 q)', 'vec4 lit(ivec2 q)') +
    'vec4 fm(ivec2 q){ vec4 v = roundEven(clamp(lit(q), 0.0, 255.0)); return v.a > 0.0 && v.a < 255.0 ? vec4(v.rgb * 255.0 / v.a, v.a) : v; }';
  TWINS.zoomstreaks = function (q, W, H, ps, col) {
    const amt = cl(q('amount', 0.5), 0, 1); if (!(amt > 0)) return [];
    const n = cl(Math.round(q('samples', 10)) || 10, 4, 32), thr = cl(q('threshold', 0), 0, 100);
    return whole([{ u: { c: centre(q, W, H), n: n, k: 0.16 + 0.74 * amt, thr: thr > 0 ? thr / 100 : -1, into: pick(q, 'dir') === 1, tint: rgb(col('color', '#ffffff')) }, body: inLight(
      'vec4 fm(ivec2 q){ vec4 o = O(q); vec2 xy = vec2(q), d = u_c - xy; vec3 s = vec3(0.0); float ws = 0.0; int n = int(u_n);' +
      ' for (int k = 1; k <= n; k++) { float f = float(k) / u_n * u_k; if (u_into > 0.5) f = -f; vec4 c = O(ivec2(xy + d * f));' +
      '  float w = luma(c.rgb) * (c.a / 255.0) / 255.0; if (u_thr >= 0.0) w = w <= u_thr ? 0.0 : (u_thr >= 1.0 ? 1.0 : (w - u_thr) / (1.0 - u_thr));' +
      '  w = w * w * (1.0 - float(k) / (u_n + 1.0)); s += c.rgb * w; ws += w; }' +
      ' if (!(ws > 0.0)) return o; s = min(s * (u_k / u_n), vec3(255.0)) * u_tint;' +
      ' return vec4(255.0 - (255.0 - o.rgb) * (255.0 - s) / 255.0, max(o.a, max(s.r, max(s.g, s.b)))); }') }]);
  };
  TWINS.linstreaks = function (q, W, H, ps, col) {
    const len = cl(q('length', 30), 0, 80); if (!(len > 0)) return [];
    const a = q('angle', 90) * Math.PI / 180, n = cl(Math.round(q('samples', 8)) || 8, 4, 32), thr = cl(q('threshold', 0), 0, 100);
    return whole([{ u: { d: [Math.cos(a) * len / n, Math.sin(a) * len / n], n: n, sides: pick(q, 'both') === 1 ? 2 : 1, thr: thr > 0 ? thr / 100 : -1, tint: rgb(col('color', '#ffffff')) }, body:
      'vec4 fm(ivec2 q){ vec4 o = O(q); if (o.a <= 0.0) return o; vec2 xy = vec2(q); vec3 s = vec3(0.0); int n = int(u_n), m = int(u_sides);' +
      ' for (int k = 1; k <= n; k++) for (int j = 0; j < m; j++) { vec4 c = O(ivec2(floor(xy + (j == 0 ? -u_d : u_d) * float(k) + 0.5))); if (c.a <= 0.0) continue;' +
      '  float w = luma(c.rgb) / 255.0; if (u_thr >= 0.0) w = w <= u_thr ? 0.0 : (u_thr >= 1.0 ? 1.0 : (w - u_thr) / (1.0 - u_thr));' +
      '  s += c.rgb * (w * w * (1.0 - float(k) / (u_n + 1.0))); }' +
      ' s = min(s / (u_n * 0.5), vec3(255.0)) * u_tint; return vec4(255.0 - (255.0 - o.rgb) * (255.0 - s) / 255.0, o.a); }' }]);
  };
  TWINS.spinstreaks = function (q, W, H) {
    const amt = cl(q('amount', 0.5), 0, 1); if (!(amt > 0.001)) return [];
    const n = cl(Math.round(q('samples', 10)) || 10, 4, 32), da = amt * 0.5 / (n - 1), dec = cl(q('decay', 0.6), 0, 2), back = pick(q, 'dir') === 1; let tot = 0;
    const T = chTab(n, 32, k => { const w = 1 / (1 + k * (9 / (n - 1)) * dec); tot += w; return [Math.cos(k * da), back ? -Math.sin(k * da) : Math.sin(k * da), w]; });
    return whole([{ u: { c: centre(q, W, H), n: n, T: T, tot: tot, thr: cl(q('threshold', 0), 0, 100) / 100 }, body: inLight(
      'vec4 fm(ivec2 q){ vec4 o = O(q), s = vec4(0.0); vec2 d = vec2(q) - u_c, lim = vec2(float(W - 1), float(H - 1)); int n = int(u_n);' +
      ' for (int k = 0; k < n; k++) { vec4 e = u_T[k]; vec4 c = O(ivec2(clamp(u_c + vec2(d.x * e.x + d.y * e.y, d.y * e.x - d.x * e.y), vec2(0.0), lim)));' +
      '  if (u_thr > 0.0) { float l = luma(c.rgb) * (c.a / 255.0) / 255.0; if (l < u_thr) c = o + (c - o) * max(0.0, 1.0 - (u_thr - l) / 0.1); }' +
      '  s += c * e.z; }' +
      ' return s / u_tot; }') }]);
  };
  const CH_CLEAR = 'float clr(vec2 d){ if (!(u_R > 0.0)) return 1.0; float r = length(d), a = 0.6 * u_R; if (r >= u_R) return 1.0; if (r <= a) return 0.0; float k = (r - a) / (u_R - a); return k * k * (3.0 - 2.0 * k); }';
  const chClear = (q, W, H, c) => cl(q('clear', 0), 0, 100) / 100 * Math.hypot(Math.max(c[0], W - c[0]), Math.max(c[1], H - c[1]));
  TWINS.zoomblur = function (q, W, H) {
    const amt = q('amount', 0); if (!(amt > 0)) return [];
    const c = centre(q, W, H), n = cl(Math.round(q('samples', 9)), 4, 32), dir = pick(q, 'dir');
    const T = chTab(n, 32, k => { const f = n === 9 ? k / 9 : (k / (n - 1)) * (8 / 9); return [dir === 1 ? 1 + f * amt * 0.35 : (dir === 2 ? 1 - (f - 4 / 9) * amt * 0.35 : 1 - f * amt * 0.35)]; });
    return whole([{ u: { c: c, n: n, T: T, R: chClear(q, W, H, c) }, body: inLight(CH_CLEAR +
      'vec4 fm(ivec2 q){ vec4 o = O(q), s = vec4(0.0); vec2 d = vec2(q) - u_c; float w = clr(d), m = 0.0; if (w <= 0.0) return o; int n = int(u_n);' +
      ' for (int k = 0; k < n; k++) { ivec2 i = ivec2(u_c + d * u_T[k].x); if (!on(i)) continue; s += O(i); m += 1.0; }' +
      ' if (m < 0.5) return o; s /= m; return w >= 1.0 ? s : o + (s - o) * w; }') }]);
  };
  TWINS.spinblur = function (q, W, H) {
    const amt = cl(q('amount', 0.5), 0, 1); if (!(amt > 0)) return [];
    const c = centre(q, W, H), span = amt * 0.4, n = cl(Math.round(q('samples', 9)), 3, 33), half = (n - 1) / 2, dir = pick(q, 'dir');
    const T = chTab(n, 33, k => { const a = dir === 1 ? (k / (n - 1)) * 2 * span : (dir === 2 ? -((k / (n - 1)) * 2 * span) : (k - half) / half * span); return [Math.cos(a), Math.sin(a)]; });
    return whole([{ u: { c: c, n: n, T: T, R: chClear(q, W, H, c) }, body: inLight(CH_CLEAR +
      'vec4 fm(ivec2 q){ vec4 o = O(q), s = vec4(0.0); vec2 d = vec2(q) - u_c, lim = vec2(float(W - 1), float(H - 1)); float w = clr(d); if (w <= 0.0) return o; int n = int(u_n);' +
      ' for (int k = 0; k < n; k++) { vec4 e = u_T[k]; s += O(ivec2(clamp(u_c + vec2(d.x * e.x - d.y * e.y, d.x * e.y + d.y * e.x), vec2(0.0), lim) + 0.5)); }' +
      ' s /= u_n; return w >= 1.0 ? s : o + (s - o) * w; }') }]);
  };
  TWINS.lensblur = function (q, W, H, ps) {
    const ps0 = ps > 0 ? ps : 1, r = cl(q('radius', 10), 0, 120), rp = r / ps0;
    if (rp < 1) return []; if (!(rp <= 30)) return null;
    const n = cl(Math.round(q('samples', 16)), 8, 32), bl = pick(q, 'blades'), sides = bl === 1 ? 6 : (bl === 2 ? 5 : (bl === 3 ? 4 : 0));
    const rot = q('rotation', 0), ro = rot % 360 !== 0 ? rot * Math.PI / 180 : 0, ratio = cl(q('ratio', 100), 50, 200), sec = sides ? Math.PI * 2 / sides : 0, ap = sides ? Math.cos(Math.PI / sides) : 1;
    const T = chTab(n, 32, k => {
      const a = k * 2.399963; let rd = r * Math.sqrt((k + 0.5) / n); if (sides) { const aa = ro ? a - ro : a; rd *= ap / Math.cos(aa - Math.floor(aa / sec) * sec - sec / 2); }
      return [Math.cos(a) * rd * (ratio < 100 ? ratio / 100 : 1), Math.sin(a) * rd * (ratio > 100 ? 100 / ratio : 1)];
    });
    const body = r < 1
      ? 'vec4 fm(ivec2 q){ vec2 xy = vec2(q); vec4 s = vec4(0.0); float ws = 0.0; int n = int(u_n);' +
        ' for (int k = 0; k < n; k++) { vec2 p = xy + u_T[k].xy, f = floor(p), t = p - f; ivec2 i = ivec2(f);' +
        '  vec4 c = mix(mix(O(i), O(i + ivec2(1, 0)), t.x), mix(O(i + ivec2(0, 1)), O(i + ivec2(1, 1)), t.x), t.y);' +
        '  float w = 1.0; if (u_glow > 0.0) { float l = luma(c.rgb) / 255.0, h = u_th < 1.0 && l > u_th ? (l - u_th) / (1.0 - u_th) : 0.0; w = 1.0 + u_glow * h * h; } s += c * w; ws += w; }' +
        ' return s / ws; }'
      : 'vec4 fm(ivec2 q){ vec2 xy = vec2(q); vec4 s = vec4(0.0); float ws = 0.0; int n = int(u_n);' +
        ' for (int k = 0; k < n; k++) { vec4 c = O(ivec2(xy + u_T[k].xy)); float w = 1.0; if (u_glow > 0.0) { float l = luma(c.rgb) / 255.0, h = u_th < 1.0 && l > u_th ? (l - u_th) / (1.0 - u_th) : 0.0; w = 1.0 + u_glow * h * h; } s += c * w; ws += w; }' +
        ' return s / ws; }';
    return whole([{ u: { n: n, T: T, glow: cl(q('bloom', 0), 0, 300) / 100, th: cl(q('threshold', 60), 0, 100) / 100 }, body: inLight(body) }]);
  };
  const CH_LINE = 'ivec2 along(ivec2 q, int k){ bool h = u_sh > 0.5; int u = h ? q.x : q.y, v = h ? q.y : q.x, n = u + k; v += int(floor(float(n) * u_m + 0.5)) - int(floor(float(u) * u_m + 0.5)); return h ? ivec2(n, v) : ivec2(v, n); }';
  const CH_TWINK = 'float bit(ivec3 c){ uint h = (uint(c.x) * 374761393u) ^ (uint(c.y) * 668265263u) ^ (uint(c.z) * 1274126177u) ^ (uint(int(u_seed) + 1) * 1442695041u); h = (h ^ (h >> 13)) * 1103515245u; h = (h ^ (h >> 16)) * 2246822519u; h ^= h >> 13; return float(h) / 4294967296.0; }' +
    'float plane(ivec3 c, vec2 u){ return mix(mix(bit(c), bit(c + ivec3(1, 0, 0)), u.x), mix(bit(c + ivec3(0, 1, 0)), bit(c + ivec3(1, 1, 0)), u.x), u.y); }' +
    'float glim(vec2 p){ vec2 c = floor(p), u = p - c; u = u * u * (3.0 - 2.0 * u); ivec3 i = ivec3(ivec2(c), int(u_z.x)); return mix(plane(i, u), plane(i + ivec3(0, 0, 1), u), u_z.y); }';
  RECIPES.starglow = function (q, W, H, ps, col, fm, x) {
    const amt = cl(q('amount', 1), 0, 2); if (!(amt > 0)) return [];
    const thr = cl(q('threshold', 70), 0, 100) / 100 * 255; if (thr >= 255) return [];
    const arms = [4, 6, 8][cl(Math.round(q('arms', 0)), 0, 2)], from = cl(Math.round(q('from', 0)), 0, 2), tw = cl(q('twinkle', 0), 0, 100) / 100;
    let len = q('length', 60 * ps); if (!(len > 0)) len = 60 * ps; len = cl(len, 0.5, 400 * ps);
    const tl = x.layer ? FM.fxLocalTime(x.layer, x.t) : x.t, el = isFinite(tl) ? Math.max(0, tl) : 0, own = x.p || {};
    const gone = (key, d, lo, hi) => {
      if (own[key] == null) return d * el;
      const at = u => { const v = Number(FM.evalProp(own[key], u)); return isFinite(v) ? cl(v, lo, hi) : d; }, n = FM.isAnimated(own[key]) ? FM.integrateProp(own[key], x.t - el, x.t, at) : at(x.t) * el;
      return isFinite(n) ? n : 0;
    };
    const rot = q('angle', 45) + gone('spin', 0, -360, 360), ph = tw > 0 ? gone('speed', 2, 0.1, 10) : 0, zf = ph - Math.floor(ph);
    const out = [{ u: Object.assign({ thr: thr, own: from === 0 }, tw > 0 ? { tw: tw, cell: 1 / (48 * ps), z: [Math.floor(ph), zf * zf * (3 - 2 * zf)], seed: Math.round(q('seed', 0)) | 0 } : null), floats: true, body: (tw > 0 ? CH_TWINK : '') +
      'vec4 fm(ivec2 q){ vec4 c = O(q); float l = luma(c.rgb); if (c.a == 0.0 || !(l > u_thr)) return vec4(0.0); float v = (l - u_thr) / (255.0 - u_thr); v = v * v * (c.a / 255.0);' +
      (tw > 0 ? ' float n = glim((vec2(q) + 0.5) * u_cell); v *= 1.0 - u_tw + u_tw * 2.0 * n * n;' : '') +
      ' return vec4(u_own > 0.5 ? c.rgb * (v / max(c.r, max(c.g, c.b))) : vec3(v), 0.0); }' }];
    const reach = from === 2 ? [1.3, 1, 0.7] : [1, 1, 1], axes = arms / 2; let sum = -1;
    for (let j = 0; j < axes; j++) {
      const th = (rot + j * 180 / axes) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th), flat = Math.abs(c) >= Math.abs(s), m = flat ? s / c : c / s, step = Math.sqrt(1 + m * m), kk = reach.map(r => Math.exp(-3 * step / (len * r)));
      const n = Math.max(1, Math.ceil(Math.log(2.1 * len * reach[0] / step) / Math.log(4))), ends = [];
      [-1, 1].forEach(way => {
        for (let i = 0, d = 1; i < n; i++, d *= 4) out.push({ s: i ? out.length - 1 : 0, floats: true, u: { sh: flat, m: m, d: way * d, w: kk.map(k => Math.pow(k, d)) }, body: CH_LINE +
          'vec4 fm(ivec2 q){ vec3 s = S(q).rgb, w = vec3(1.0); for (int j = 1; j < 4; j++) { w *= u_w; ivec2 p = along(q, j * int(u_d)); if (!on(p)) break; s += S(p).rgb * w; } return vec4(s, 0.0); }' });
        ends.push(out.length - 1);
      });
      out.push({ s: ends[0], a: ends[1], b: sum < 0 ? 0 : sum, floats: true, u: { sh: flat, m: m, w: kk, k: step / ps, more: sum >= 0 }, body: CH_LINE +
        'vec4 fm(ivec2 q){ vec3 s = S(q).rgb; ivec2 p = along(q, 1); if (on(p)) s += A(p).rgb * u_w; s *= u_k; if (u_more > 0.5) s += B(q).rgb; return vec4(s, 0.0); }' });
      sum = out.length - 1;
    }
    out.push({ s: sum, u: { amt: amt, col: from === 1 ? rgb(col('color', '#ffffff')) : [1, 1, 1] }, body:
      'vec4 fm(ivec2 q){ vec4 o = O(q); vec3 l = roundEven(255.0 * (1.0 - exp(-u_amt * S(q).rgb))) * u_col; if (l.r + l.g + l.b <= 0.0) return o; float a = o.a / 255.0;' +
      ' vec3 c = a > 0.0 ? 255.0 - (255.0 - o.rgb) * (255.0 - l) / 255.0 : vec3(0.0); if (o.a >= 255.0) return vec4(c, o.a);' +
      ' float n = a + (1.0 - a) * max(l.r, max(l.g, l.b)) / 255.0; return n > 0.0 ? vec4((a * c + (1.0 - a) * l) / n, n * 255.0) : o; }' });
    return whole(out);
  };
  RECIPES.rays = function (q, W, H, ps, col, fm, x) {
    const n = cl(Math.round(q('count', 16)), 3, 64), cx = W * q('x', 50) / 100, cy = H * q('y', 50) / 100, ph = (q('phase', 0) + x.rate('spin', 0)) * Math.PI / 180;
    return whole([{ u: { c: [cx, cy], n: n, ph: ph - Math.floor(ph / (2 * Math.PI)) * 2 * Math.PI, k: q('intensity', 60) / 100, col: ink(col('color', '#000000')), hard: pick(q, 'edges') === 1, fade: cl(q('fade', 0), 0, 100) / 100, far: Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) || 1 }, body:
      'vec4 fm(ivec2 q){ vec4 o = O(q); if (o.a == 0.0) return o; vec2 d = vec2(q) - u_c; float a = (d.x == 0.0 && d.y == 0.0 ? 0.0 : atan(d.y, d.x)) + u_ph, x = a * u_n, r = length(d);' +
      ' float c = cos(x - 6.283185307179586 * floor(x * 0.15915494309189535)), v = c * 0.5 + 0.5; if (u_hard > 0.5) v = clamp(0.5 + c * max(r, 0.5) / u_n, 0.0, 1.0);' +
      ' if (u_fade > 0.0) v *= max(0.0, 1.0 - u_fade * r / u_far); float m = v * u_k; return vec4(o.rgb * (1.0 - m) + u_col * m, o.a); }' }]);
  };
  const RELIGHT = [
    'vec3 fmToLight(vec3 c){ return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }',
    'vec3 fmFromLight(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }',
    'float fmBox(float v, float n, float f){ return smoothstep(-n - f, -n + f, v) - smoothstep(n - f, n + f, v); }',
    'float fmBar(float v, float a, float f){ return 1.0 - smoothstep(a - 0.05 - f, a - 0.05 + f, v) + smoothstep(a + 0.05 - f, a + 0.05 + f, v); }',
    'float fmLamp(vec2 d, float r2, float r){',
    '  if (u_shape < 0.5) return pow(1.0 + r2 / 0.81, -1.5);',
    '  if (u_shape < 1.5) return (1.0 - smoothstep(0.80, 1.10, r)) * (1.0 - 0.22 * min(r2, 1.2)) + 0.10 / (1.0 + r2);',
    '  float a = d.x + 0.42 * d.y, f = 0.035 + 0.030 * clamp(d.y + 1.0, 0.0, 3.0);',
    '  return fmBox(a, 0.78, f) * fmBox(d.y, 1.08, f) * fmBar(a, 0.0, f) * fmBar(d.y, -0.36, f) * fmBar(d.y, 0.36, f) + 0.12 / (1.0 + r2);',
    '}',
    'vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s); if (c.a <= 0.0) return c;',
    '  vec2 k = s * full, d = u_ax.xy * k.x + u_ax.zw * k.y + u_at;',
    '  float r2 = dot(d, d), r = sqrt(r2);',
    '  vec3 p = fmToLight(fmPlain(c)), v = p * (u_am + u_li * fmLamp(d, r2, r)) + u_hz * exp(-2.4 * r), e = max(p, vec3(0.8));',
    '  vec3 o = e + (1.0 - e) * (1.0 - exp(-max(v - e, vec3(0.0)) / max(1.0 - e, vec3(1e-4))));',
    '  return vec4(clamp(fmFromLight(mix(v, o, step(e, v))), 0.0, 1.0) * c.a, c.a);',
    '}'].join('\n');
  RECIPES.relight = function (q, W, H, ps, col, fm, x) {
    const n = FM.lightNumbers(q('kind', 0), q('strength', 70), q('size', 55), q('warmth', 0)); if (!n) return [];
    const m = FM.lightPlace(x.layer, x.t, x.scene, q('x', 50), q('y', 50), n.r, ps, x.ox || 0, x.oy || 0);
    return [{ body: RELIGHT, u: { ax: m.slice(0, 4), at: m.slice(4), am: n.am, li: n.li, hz: n.hz, shape: n.shape } }];
  };
  const CH_SKIN = 'float sm(float a, float b, float x){ float u = clamp((x - a) / (b - a), 0.0, 1.0); return u * u * (3.0 - 2.0 * u); }' +
    'float skin(vec3 c){ float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)); if (!(hi > 0.0 && hi > lo)) return 0.0; float n = hi - lo, sat = n / hi, h;' +
    ' if (hi == c.r) h = 60.0 * ((c.g - c.b) / n); else if (hi == c.g) h = 60.0 * (2.0 + (c.b - c.r) / n); else h = 60.0 * (4.0 + (c.r - c.g) / n); if (h > 180.0) h -= 360.0;' +
    ' return sm(-12.0, 2.0, h) * (1.0 - sm(38.0, 52.0, h)) * sm(0.1, 0.18, sat) * (1.0 - sm(0.6, 0.75, sat)) * sm(0.15, 0.3, hi / 255.0); }';
  RECIPES.softskin = function (q, W, H) {
    if (Math.round(q('look', 0)) === 1) return chSkinSmooth(q, W, H); if (Math.round(q('view', 0)) === 1 || q('brighten', 0) > 0) return null;
    const amt = cl(q('amount', 0.85), 0, 1); if (!(amt > 0)) return [];
    const sigma = cl(q('radius', 10), 0.5, 60) / 2, keep = cl(q('keep', 50), 0, 100);
    const out = [{ body: 'vec4 fm(ivec2 q){ vec4 o = O(q); return vec4(o.rgb * (o.a / 255.0), o.a); }' }];
    FM._boxesForGauss(Math.max(0.5, sigma)).forEach(r => { r = Math.round(r); if (r >= 1) { chBox(out, out.length - 1, r, false, { add: r }); chBox(out, out.length - 1, r, true, { add: r }); } });
    out.push({ u: { amt: amt, thr: 4 + (100 - keep) * 0.9, only: Math.round(q('only', 0)) === 1 }, body: CH_SKIN +
      'vec4 fm(ivec2 q){ vec4 o = O(q), s = S(q); if (o.a == 0.0 || s.a < 1.0) return o; vec3 b = min(s.rgb * (255.0 / s.a), vec3(255.0));' +
      ' float w = u_amt * (1.0 - sm(0.0, u_thr, abs(luma(o.rgb) - luma(b)))); if (u_only > 0.5 && w > 0.0) w *= skin(o.rgb); return w <= 0.0 ? o : vec4(o.rgb + (b - o.rgb) * w, o.a); }' });
    return whole(out);
  };
  function chLeast(out, W, H) {
    let s = -1, w = W, h = H;
    do { w = Math.ceil(w / 8); h = Math.ceil(h / 8); out.push({ s: s, w: w, h: h, body: 'vec4 fm(ivec2 q){ float m = 255.0; for (int i = 0; i < 64; i++) m = min(m, S(q * 8 + ivec2(i & 7, i >> 3)).a); return vec4(m); }' }); s = out.length - 1; } while (w > 1 || h > 1);
    return s;
  }
  const CH_RUN = 'vec4 fm(ivec2 q){ ivec2 e = ivec2(u_e), z = max(e, ivec2(0)); vec3 s = vec3(0.0); float w = 1.0; int n = int(u_n);' +
    ' for (int k = 0; k < n && w > 0.0; k++) { ivec2 p = q + e * k; float g = 0.0; if (on(p + e)) { vec2 v = A(p + z).xy; float x = e.y == 0 ? v.x : v.y; if (x < 1023.0) g = exp(u_la * (1.0 + x * u_la1 + x * x * u_la2)); }' +
    '  s += S(p).rgb * (w * (1.0 - g)); w *= g; } return vec4(u_end > 0.5 ? s / (1.0 - w) : s, w); }';
  const CH_RUNS = 'vec4 fm(ivec2 q){ ivec2 e = ivec2(u_e) * int(u_d); vec3 s = vec3(0.0); float w = 1.0; int n = int(u_n); for (int k = 0; k < n && w > 0.0; k++) { vec4 c = S(q + e * k); s += c.rgb * w; w *= c.a; }' +
    ' return vec4(u_end > 0.5 ? s / (1.0 - w) : s, w); }';
  function chSkinSmooth(q, W, H) {
    const amt = cl(q('amount', 0.85), 0, 1), view = Math.round(q('view', 0)) === 1, lift = view ? 0 : cl(q('brighten', 0), 0, 100) / 100;
    if (!(amt > 0)) return view ? whole([{ body: 'vec4 fm(ivec2 q){ return vec4(vec3(0.0), O(q).a); }' }]) : [];
    const reach = cl(q('radius', 10), 0.5, 80), keep = cl(q('keep', 50), 0, 100), range = 30 + (100 - keep) * 2.2, steep = Math.pow(30 + (100 - keep) * 0.3, 2), out = [];
    const sf = 1.2 * Math.min(1, reach / 22), k0 = sf * sf / 4, least = chLeast(out, W, H);
    out.push({ s: -1, a: least, floats: true, u: { q: [1 - 2 * k0, k0] }, body: 'vec4 fm(ivec2 q){ bool cl = A(ivec2(0)).a < 255.0; vec4 s = vec4(0.0);' +
      ' for (int i = 0; i < 9; i++) { int x = i % 3 - 1, y = i / 3 - 1; float w = (x == 0 ? u_q.x : u_q.y) * (y == 0 ? u_q.x : u_q.y); vec4 c = S(q + ivec2(x, y)); s += (cl ? vec4(c.rgb * (c.a / 255.0), c.a) : vec4(c.rgb, 255.0)) * w; }' +
      ' return cl ? s : vec4(s.rgb, 255.0); }' });
    out.push({ s: out.length - 1, a: least, floats: true, u: { q: [1 - 2 * k0, k0] }, body: 'vec4 fm(ivec2 q){ bool cl = A(ivec2(0)).a < 255.0; vec4 s = vec4(0.0);' +
      ' for (int i = 0; i < 9; i++) { int x = i % 3 - 1, y = i / 3 - 1; s += S(q + ivec2(x, y)) * ((x == 0 ? u_q.x : u_q.y) * (y == 0 ? u_q.x : u_q.y)); }' +
      ' return vec4(cl ? (s.a > 2.55e-4 ? clamp(s.rgb * (255.0 / s.a), 0.0, 255.0) : O(q).rgb) : s.rgb, 255.0); }' });
    const F = out.length - 1, D = F + 1;
    out.push({ s: F, a: least, floats: true, body: 'float gap(ivec2 q, ivec2 p){ if (!on(p)) return 0.0; vec3 d = abs(S(q).rgb - S(p).rgb); float s = d.r + d.g + d.b;' +
      ' if (A(ivec2(0)).a < 255.0) { float a = O(q).a, b = O(p).a; s = a < 8.0 || b < 8.0 ? 1023.0 : s + abs(a - b) * 3.0; } return min(1023.0, floor(s + 0.5)); }' +
      'vec4 fm(ivec2 q){ return vec4(gap(q, q - ivec2(1, 0)), gap(q, q - ivec2(0, 1)), 0.0, 0.0); }' });
    let J = F;
    for (let k = 1; k <= 3; k++) {
      const sh = reach * Math.sqrt(3) * Math.pow(2, 3 - k) / Math.sqrt(63), far = Math.max(2, 4.2 * sh), m = far <= 10 ? 1 : (far <= 100 ? 2 : 3), n = Math.ceil(Math.pow(far, 1 / m));
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(e => {
        for (let i = 0; i < m; i++) out.push(i ? { floats: true, u: { e: e, n: n, d: Math.pow(n, i), end: i === m - 1 }, body: CH_RUNS } : { s: J, a: D, floats: true, u: { e: e, n: n, la: -Math.SQRT2 / sh, la1: reach / range, la2: reach / steep, end: m === 1 }, body: CH_RUN });
        J = out.length - 1;
      });
    }
    out.push({ s: J, a: F, b: D, u: { amt: amt, only: Math.round(q('only', 0)) === 1, view: view, lift: lift, soft: range / 3, grain: 1 - keep / 100 }, body: CH_SKIN +
      'vec4 fm(ivec2 q){ vec4 o = O(q); if (o.a == 0.0) return o; vec3 j = S(q).rgb, f = A(q).rgb; float w = u_amt, free = 1.0; if (u_only > 0.5) w *= skin(j);' +
      ' if (u_view > 0.5 || u_lift > 0.0) { vec2 v = B(q).xy; float s = max(max(v.x, v.y), max(q.x < W - 1 ? B(q + ivec2(1, 0)).x : 0.0, q.y < H - 1 ? B(q + ivec2(0, 1)).y : 0.0)); free = u_soft / (u_soft + s * s / u_soft); }' +
      ' if (u_view > 0.5) return vec4(vec3(w * free * 255.0), o.a); if (w <= 0.0) return o;' +
      ' vec3 d = o.rgb - f; float l = luma(d); vec3 c = o.rgb - (f - j + d * (u_grain / (1.0 + l * l / 144.0))) * w; return vec4(c + (255.0 - c) * (0.5 * u_lift * w * free), o.a); }' });
    return whole(out);
  }
  RECIPES.clarity = function (q, W, H, ps) {
    const c = cl(q('clarity', 30), -100, 100) / 100, tx = cl(q('texture', 0), -100, 100) / 100, dh = cl(q('dehaze', 0), -100, 100) / 100; if (!c && !tx && !dh) return [];
    const R = cl(q('radius', 60), 10, 200) * ps, sky = cl(q('sky', 50), 0, 100) / 100, haze = [[255, 255, 255], [226, 236, 250], [252, 238, 218]][cl(Math.round(q('hazecol', 0)), 0, 2)];
    let ga = c > 0 ? 1.5 * c : c, gb = tx > 0 ? 2 * tx : tx; if (ga < 0 && gb < 0 && ga + gb < -1) { const k = -1 / (ga + gb); ga *= k; gb *= k; }
    const out = [{ u: { haze: haze }, floats: true, body:
      'vec4 fm(ivec2 q){ vec4 c = O(q); ivec3 i = ivec3(c.rgb); vec3 h = c.rgb * 255.0 / u_haze; float a = c.a / 255.0; return vec4(float((299 * i.r + 587 * i.g + 114 * i.b + 500) / 1000) * a, floor(min(255.0, min(h.r, min(h.g, h.b))) + 0.5) * a, 0.0, a); }' }];
    const tent = b => { let at = 0; [false, false, true, true].forEach(down => { at = chBox(out, at, Math.max(1, Math.min(300, Math.round(b))), down, { floats: true, zero: true }); }); return at; };
    const wide = ga !== 0 || dh > 0 ? tent(R / 2) : 0, fine = gb !== 0 ? tent(R / 16) : 0;
    out.push({ s: wide, a: fine, u: { ga: ga, gb: gb, P: cl(q('protect', 100), 0, 100) / 100, dh: dh, sky: sky, haze: haze, om: 0.9, fog: 0.75, s0: 0.6, s1: 0.9 }, body:
      'vec4 fm(ivec2 q){ vec4 o = O(q), w = S(q), f = A(q); if (o.a == 0.0) return o; vec3 c = o.rgb; ivec3 i = ivec3(c); float Y = float((299 * i.r + 587 * i.g + 114 * i.b + 500) / 1000), p = 0.0;' +
      ' if (u_ga != 0.0 && w.a > 0.0) p += u_ga * (Y - w.r / w.a); if (u_gb != 0.0 && f.a > 0.0) p += u_gb * (Y - f.r / f.a); float L = Y / 255.0; p = p * ((1.0 - u_P) + u_P * 4.0 * L * (1.0 - L)) / 255.0;' +
      ' if (p < 0.0) { float l = luma(c) / 255.0; if (l > 0.0) c *= l / (l - p); } else if (p > 0.0) { float v = 1.0 - luma(c) / 255.0; if (v > 0.0) c = 255.0 - (255.0 - c) * (v / (v + p)); }' +
      ' if (u_dh > 0.0) { vec3 e = c / u_haze; float b = w.a > 0.0 ? w.g / w.a / 255.0 : 0.0, v = min(b, min(e.r, min(e.g, e.b))); if (v > 0.0) { float k = clamp((b - u_s0) / (u_s1 - u_s0), 0.0, 1.0), x = u_om * u_dh * (1.0 - u_sky * k * k * (3.0 - 2.0 * k)) * v; c = (c - u_haze * x) / (1.0 - x); } }' +
      ' else if (u_dh < 0.0) c += (u_haze - c) * (-u_dh * u_fog); return vec4(c, o.a); }' });
    return whole(out);
  };
  const CH_RIM = 'bool rim(ivec2 q){ return q.x < 1 || q.y < 1 || q.x > W - 2 || q.y > H - 2; }' +
    'vec4 at2(vec2 f){ f = clamp(f, vec2(0.0), vec2(float(W - 1), float(H - 1))); vec2 c = floor(f), r = f - c; ivec2 i = ivec2(c); return mix(mix(O(i), O(i + ivec2(1, 0)), r.x), mix(O(i + ivec2(0, 1)), O(i + 1), r.x), r.y); }';
  const CH_FILL = 'vec3 way(ivec2 q, vec2 e, float k){ ivec2 p = q + ivec2(floor(e * k + 0.50001)); return rim(p) ? vec3(0.0) : abs(S(p).rgb); }' +
    'vec3 fill(ivec2 q, vec2 e, vec3 v){ vec3 r = min(max(way(q, e, -2.0), way(q, e, -3.0)), max(way(q, e, 2.0), way(q, e, 3.0))) / max(abs(v), vec3(0.000001)); return u_shrink + (1.0 - u_shrink) * min(r, vec3(1.0)); }';
  const chWide = (v, most, ps) => { const w = cl(v, 1, most), g = w === 1 ? 1 : ps * w; return { shrink: w === 1 ? Math.min(1, ps) : Math.min(1, g), far: g > 1 ? g : 0 }; };
  RECIPES.emboss = function (q, W, H, ps) {
    const w = chWide(q('relief', 1), 10, ps), ang = q('angle', 135), th = (ang - 90) * Math.PI / 180;
    const L = ang === 135 ? [1, 1] : [Math.SQRT2 * Math.cos(th), Math.SQRT2 * Math.sin(th)], m = Math.max(Math.abs(L[0]), Math.abs(L[1])) || 1;
    const up = CH_RIM + 'vec3 up(ivec2 q){ vec3 s = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 d = vec2(float(x), float(y)); s += (u_far > 0.0 ? at2(vec2(q) + d * u_far).rgb : O(q + ivec2(x, y)).rgb) * dot(d, u_L); } return u_mono > 0.5 ? vec3(luma(s)) : s; }';
    const u = { far: w.far, L: L, mono: pick(q, 'mono') === 1 }, lay = { k: q('amount', 1), bl: cl(q('blend', 100), 0, 100) / 100 };
    if (w.shrink === 1) return whole([{ u: Object.assign(lay, u), body: up + 'vec4 fm(ivec2 q){ vec4 o = O(q); return rim(q) ? o : vec4(o.rgb + (128.0 + up(q) * u_k - o.rgb) * u_bl, o.a); }' }]);
    return whole([{ u: u, floats: true, body: up + 'vec4 fm(ivec2 q){ return rim(q) ? vec4(0.0) : vec4(up(q), 0.0); }' },
      { u: Object.assign(lay, { e: [L[0] / m, L[1] / m], shrink: w.shrink }), body: CH_RIM + CH_FILL +
        'vec4 fm(ivec2 q){ vec4 o = O(q); if (rim(q)) return o; vec3 a = S(q).rgb, f = fill(q, u_e, a), v = 128.0 + clamp(a * u_k * u_shrink / f, -128.0, 127.0) * f; return vec4(o.rgb + (v - o.rgb) * u_bl, o.a); }' }]);
  };
  RECIPES.edge = function (q, W, H, ps, col) {
    const w = chWide(q('width', 1), 8, ps), k = q('amount', 1) || 1;
    const u = { lt: ink(col('light', '#ffffff')), dk: ink(col('dark', '#000000')), own: pick(q, 'colour') === 1, ink: pick(q, 'blend') === 1, inv: pick(q, 'polarity') === 1, thr: cl(q('threshold', 0), 0, 100) / 100 * 255, mix: cl(q('mix', 100), 0, 100) / 100 };
    const sob = CH_RIM + 'float Y(ivec2 q, int x, int y){ return luma(u_far > 0.0 ? at2(vec2(q) + vec2(float(x), float(y)) * u_far).rgb : O(q + ivec2(x, y)).rgb); }' +
      'vec3 sob(ivec2 q){ float a = Y(q, -1, -1), b = Y(q, 0, -1), c = Y(q, 1, -1), d = Y(q, -1, 0), e = Y(q, 1, 0), f = Y(q, -1, 1), g = Y(q, 0, 1), h = Y(q, 1, 1);' +
      ' vec2 v = vec2((c + 2.0 * e + h) - (a + 2.0 * d + f), (f + 2.0 * g + h) - (a + 2.0 * b + c)); return vec3(length(v) * u_k, v); }';
    const paint = 'vec4 lay(vec4 o, float m){ if (u_inv > 0.5) m = 255.0 - m; if (u_ink > 0.5) return vec4(o.rgb * (1.0 - u_mix * (1.0 - (u_dk + (u_lt - u_dk) * (u_inv > 0.5 ? m : 255.0 - m) / 255.0) / 255.0)), o.a);' +
      ' vec3 g = u_inv > 0.5 ? u_lt : u_dk, c = u_own > 0.5 ? g + (o.rgb - g) * (u_inv > 0.5 ? 255.0 - m : m) / 255.0 : u_dk + (u_lt - u_dk) * m / 255.0; return vec4(o.rgb + (c - o.rgb) * u_mix, o.a); }';
    if (w.shrink === 1) return whole([{ u: Object.assign(u, { far: w.far, k: k }), body: sob + paint + 'vec4 fm(ivec2 q){ vec4 o = O(q); if (rim(q)) return o; float m = min(255.0, sob(q).x); if (u_thr > 0.0 && m < u_thr) m = 0.0; return lay(o, m); }' }]);
    return whole([{ u: { far: w.far, k: k }, floats: true, body: sob + 'vec4 fm(ivec2 q){ return rim(q) ? vec4(0.0) : vec4(sob(q), 0.0); }' },
      { u: Object.assign(u, { shrink: w.shrink }), body: CH_RIM + CH_FILL + paint +
        'vec4 fm(ivec2 q){ vec4 o = O(q); if (rim(q)) return o; vec3 r = S(q).rgb; float m = 0.0; if (r.x > 0.0) { float f = fill(q, r.yz / max(abs(r.y), abs(r.z)), r.xxx).x; m = min(255.0, r.x * u_shrink / f); if (u_thr > 0.0 && m < u_thr) m = 0.0; m *= f; } return lay(o, m); }' }]);
  };
  RECIPES.crosshatch = function (q, W, H, ps, col) {
    const s0 = cl(Math.round(q('spacing', 7)), 3, 30), sp = Math.max(1, Math.round(s0 * ps)), f = cl(q('density', 50), 0, 100) / 50, small = ps < 1, K = small ? Math.min(4, Math.ceil(1 / ps)) : 1;
    const w = cl(q('weight', 1), 1, 5), a = q('angle', 0), ra = a % 360 !== 0 ? a * Math.PI / 180 : 0;
    let wt = Math.max(0.5, w * ps); if (wt > sp - 1) wt = Math.max(0.5, sp - 1); if (small) wt = w > s0 - 1 ? Math.max(0.5, s0 - 1) : w;
    return whole([{ u: { sp: small ? s0 : sp, wt: wt, K: K, inv: small ? 1 / ps : 1, t: [0.75 * f, 0.5 * f, 0.25 * f], cs: [Math.cos(ra), Math.sin(ra)], ink: ink(col('color', '#000000')), paper: ink(col('color2', '#ffffff')), pp: cl(q('paper', 0), 0, 100) / 100 }, body:
      'bool line(float a){ return a - u_sp * floor(a / u_sp + 0.0005) < u_wt; }' +
      'vec4 fm(ivec2 q){ vec4 o = O(q); if (o.a == 0.0) return o; float l = luma(o.rgb) / 255.0, h = 0.0; vec3 g = o.rgb + (u_paper - o.rgb) * u_pp; int n = int(u_K);' +
      ' if (l < u_t.x) for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) { vec2 e = floor((vec2(q) + (vec2(float(i), float(j)) + 0.5) / u_K) * u_inv + 0.0001); e = vec2(e.x * u_cs.x + e.y * u_cs.y, e.y * u_cs.x - e.x * u_cs.y);' +
      '  if (line(e.x + e.y) || (l < u_t.y && line(e.x - e.y)) || (l < u_t.z && line(e.y))) h += 1.0; }' +
      ' return vec4(g + (u_ink - g) * (h / (u_K * u_K)), o.a); }' }]);
  };
  const CH_SMALL = 'vec4 fm(ivec2 q){ int k = int(u_k); vec4 s = vec4(0.0); float n = 0.0; for (int i = 0; i < k * k; i++) { ivec2 p = q * k + ivec2(i % k, i / k); if (p.x >= int(u_of.x) || p.y >= int(u_of.y)) continue;' +
    ' if (u_lay > 0.5) { vec4 o = O(p); s += vec4((o.rgb - 128.0) * o.a, o.a) / 255.0; } else s += S(p); n += 1.0; } return s / n; }';
  function chSoft(out, src, W, H, k, r, n) {
    const o = { floats: true, w: Math.ceil(W / k), h: Math.ceil(H / k) };
    out.push(Object.assign({ s: src, u: { k: k, of: [W, H], lay: src < 0 }, body: CH_SMALL }, o));
    for (let i = 0; i < n; i++) { chBox(out, out.length - 1, r, false, o); chBox(out, out.length - 1, r, true, o); }
    return { n: out.length - 1, k: k, w: o.w, h: o.h };
  }
  const CH_TONE = 'const float MID = 0.5019607843; float tone(vec4 v){ return (luma(v.rgb) / 255.0 + MID * v.a) / max(v.a, 0.001); }';
  const chNear = (name, from) => 'vec4 ' + name + '(vec2 p, float k){ vec2 g = (p + 0.5) / k - 0.5, c = floor(g), f = g - c; ivec2 i = ivec2(c); return mix(mix(' + from + '(i), ' + from + '(i + ivec2(1, 0)), f.x), mix(' + from + '(i + ivec2(0, 1)), ' + from + '(i + ivec2(1, 1)), f.x), f.y); }';
  const chSlope = (name, from) => 'vec3 ' + name + '(vec2 p, float k){ vec2 g = (p + 0.5) / k - 0.5, c = floor(g), f = g - c, e = 1.0 - f; vec4 v = vec4(0.0), x = v, y = v;' +
    ' vec2 w[4] = vec2[4](e * e * e / 6.0, (3.0 * f * f * f - 6.0 * f * f + 4.0) / 6.0, (3.0 * (f + f * f - f * f * f) + 1.0) / 6.0, f * f * f / 6.0); vec2 d[4] = vec2[4](-0.5 * e * e, 1.5 * f * f - 2.0 * f, 0.5 + f - 1.5 * f * f, 0.5 * f * f);' +
    ' for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) { vec4 s = ' + from + '(ivec2(c) + ivec2(i - 1, j - 1)); v += s * w[i].x * w[j].y; x += s * d[i].x * w[j].y; y += s * w[i].x * d[j].y; }' +
    ' return vec3((vec2(luma(x.rgb), luma(y.rgb)) / 255.0 + (MID + u_rim) * vec2(x.a, y.a)) / k, tone(v)); }';
  const CH_NOISE = 'float hash(ivec2 p, int s){ uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u + uint(s) * 1274126177u; h = (h ^ (h >> 13)) * 1274126177u; return float((h ^ (h >> 16)) >> 8) / 16777216.0; }' +
    'float noise(vec2 v, int s){ vec2 c = floor(v), f = v - c; ivec2 i = ivec2(c); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i, s), hash(i + ivec2(1, 0), s), f.x), mix(hash(i + ivec2(0, 1), s), hash(i + ivec2(1, 1), s), f.x), f.y); }';
  const chU = (W, H) => Math.min(W, H) / 1080;
  RECIPES.ownriso = function (q, W, H) {
    const u = chU(W, H), I = FM._ownInks(pick(q, 'inks')), gr0 = 2.3 * u * cl(q('grain', 1), 0.5, 3), g = Math.max(1, gr0), fine = gr0 < 1 ? 0.82 * gr0 : 1, sl = 5.5 * u * cl(q('slip', 1), 0, 4), tab = R => chTab(3, 3, k => R[k]);
    return whole([{ u: { u: u, g: g, half: Math.max(1, g / 2), fine: fine, ramp: Math.sqrt(Math.max(0.0484, 0.488 - 0.652 * fine * fine)), take: tab(I.take), back: tab(I.back), off: tab(FM._ownSlip.map(v => [v[0] * sl, v[1] * sl])) }, body: CH_NOISE +
      'vec2 ink(ivec2 p, int k){ vec4 o = O(p); return vec2(dot(u_back[k].rgb, -log(clamp(pow(o.rgb / 255.0, vec3(0.92)) * 0.97 + 0.03, vec3(0.035), vec3(1.0)))), 1.0) * o.a / 255.0; }' +
      'float want(vec2 v, int k){ vec2 c = floor(v), f = v - c; ivec2 i = ivec2(c); vec2 m = mix(mix(ink(i, k), ink(i + ivec2(1, 0), k), f.x), mix(ink(i + ivec2(0, 1), k), ink(i + ivec2(1, 1), k), f.x), f.y); return m.y > 0.001 ? m.x / m.y : 0.0; }' +
      'vec4 fm(ivec2 q){ vec4 o = O(q); if (o.a == 0.0) return o; vec2 x = vec2(q); vec3 s = vec3(1.0); float sheet = 0.985 + 0.03 * (noise(x / (vec2(3.0, 9.0) * u_u), 5) - 0.5) + 0.02 * (hash(q, 6) - 0.5);' +
      ' for (int k = 0; k < 3; k++) { float w = clamp(want(x + u_off[k].xy, k) * 1.02 - 0.02, 0.0, 1.0) * (0.9 + 0.2 * noise(x / (vec2(90.0, 60.0) * u_u), 20 + k));' +
      '  float n = 0.56 + ((0.62 * noise(x / u_g + vec2(31.0, 17.0) * float(k), 40 + k) + 0.38 * hash(ivec2(floor(x / u_half + 0.001)), 50 + k)) * 0.86 - 0.43) * u_fine; s *= 1.0 - smoothstep(n - u_ramp * 0.5, n + u_ramp * 0.5, w) * u_take[k].rgb; }' +
      ' return vec4(vec3(246.0, 240.0, 226.0) * sheet * s, o.a); }' }]);
  };
  RECIPES.ownthermal = function (q, W, H) {
    const u = chU(W, H), c = Math.max(2, Math.round(7 * u * cl(q('cell', 1), 0.5, 4))), edges = cl(q('edges', 0.5), 0, 1) * 0.75, small = { floats: true, w: Math.ceil(W / c), h: Math.ceil(H / c) }, out = [];
    out.push(Object.assign({ u: { c: c, level: cl(q('level', 0), -50, 50) / 100 }, body:
      'float heat(vec3 c){ float l = luma(c) / 255.0, w = (c.r - 0.75 * c.b - 0.25 * c.g) / 255.0, s = (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))) / 255.0; return clamp(0.12 + 0.6 * l * l + 0.22 * l + 0.85 * w * (0.35 + 0.65 * l) + (w > 0.0 ? 0.1 : -0.1) * s + u_level, 0.0, 1.0); }' +
      'vec4 fm(ivec2 q){ int c = int(u_c); vec4 s = vec4(0.0); float n = 0.0; for (int i = 0; i < c * c; i++) { ivec2 p = q * c + ivec2(i % c, i / c); if (!on(p)) continue; vec4 o = O(p); s += vec4(heat(o.rgb) * o.a, o.a, 0.0, 0.0) / 255.0; n += 1.0; } return s / n; }' }, small));
    out.push(Object.assign({ body: CH_NOISE + 'vec4 fm(ivec2 q){ vec4 s = vec4(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += S(q + ivec2(x, y)) * float((2 - abs(x)) * (2 - abs(y)));' +
      ' return vec4((s.y > 0.0 ? s.x / s.y : 0.0) + 0.022 * (hash(q, 3) - 0.5) + 0.01 * (hash(ivec2(q.x, 0), 4) - 0.5)); }' }, small));
    const st = FM._ownStep(1.6 * u), L = edges > 0 ? chSoft(out, -1, W, H, st.k, st.r, 2) : null;
    out.push({ s: 1, a: L ? L.n : -1, sheet: { w: 256, h: 1, data: FM._ownHeat(pick(q, 'colours')), sig: 'heat' }, u: Object.assign({ c: c }, L ? { e: Math.max(1, Math.round(1.4 * u)), k: L.k, line: edges } : null), body: chNear('hot', 'S') + (L ? CH_TONE + chNear('near', 'A') + 'float at(ivec2 p){ return tone(near(vec2(clamp(p, ivec2(0), ivec2(W - 1, H - 1))), u_k)); }' : '') +
      'vec4 fm(ivec2 q){ vec4 o = O(q); if (o.a == 0.0) return o; float v = clamp(hot(vec2(q), u_c).x, 0.0, 1.0) * 255.0; int i = min(int(v), 254); vec3 c = mix(T(ivec2(i, 0)).rgb, T(ivec2(i + 1, 0)).rgb, v - float(i));' +
      (L ? ' int e = int(u_e); c *= 1.0 - u_line * smoothstep(0.05, 0.32, length(vec2(at(q + ivec2(e, 0)) - at(q - ivec2(e, 0)), at(q + ivec2(0, e)) - at(q - ivec2(0, e))))); ' : ' ') + 'return vec4(c, o.a); }' });
    return whole(out);
  };
  RECIPES.ownchrome = function (q, W, H) {
    const s = FM._ownChrome(W, H), out = [], near = chSoft(out, -1, W, H, s.near.k, s.near.r, 3), far = chSoft(out, near.n, near.w, near.h, s.far.k, s.far.r, 3);
    out.push({ s: near.n, a: far.n, sheet: { w: 1024, h: 1, data: FM._ownRoom(), sig: 'room' }, u: { k: [near.k, near.k * far.k], rim: FM._ownRim, fine: cl(q('fine', 0.5), 0, 1), deep: 60 * chU(W, H) * cl(q('depth', 1), 0.1, 3), own: cl(q('own', 0.5), 0, 1), metal: FM._ownMetal[pick(q, 'metal')] || FM._ownMetal[0] }, body:
      CH_TONE + chSlope('near', 'S') + chSlope('far', 'A') + 'vec3 room(float v){ return T(ivec2(int(clamp(v, 0.0, 1.0) * 1023.0 + 0.5), 0)).rgb; }' +
      'vec4 fm(ivec2 q){ vec4 o = O(q); if (o.a == 0.0) return o; vec3 b = far(vec2(q), u_k.y); vec2 g = (u_fine * near(vec2(q), u_k.x).xy + 0.9 * b.xy) * u_deep; float z = 1.0 / sqrt(1.0 + dot(g, g)), up = -g.y * z, side = -g.x * z;' +
      ' float v = 0.5 - 0.5 * (up * 1.25 + side * 0.35 + (b.z - 0.5) * 0.55 + (float(q.y) / float(H) - 0.5) * 0.12), lit = mix(1.0, 0.5 + 0.85 * luma(o.rgb) / 255.0, u_own), hot = pow(clamp(z * 0.55 + up * 0.5 - side * 0.25, 0.0, 1.0), 14.0) * 120.0;' +
      ' return vec4(vec3(room(v - 0.014).r, room(v).g, room(v + 0.014).b) * lit * u_metal + hot, o.a); }' });
    return whole(out);
  };
  RECIPES.ownlines = function (q, W, H) {
    const st = FM._ownStep(5 * chU(W, H)), out = [], L = chSoft(out, -1, W, H, st.k, st.r, 3), o = FM._ownLines((k, v) => q(k, v), W, H);
    out.push({ w: W, h: o.rows, floats: true, u: { k: L.k, gap: o.gap, lift: o.lift, half: o.half }, body: CH_TONE + chNear('near', 'S') +
      'vec4 fm(ivec2 q){ float y = clamp(floor((float(q.y) + 0.5) * u_gap + 0.5), 0.0, float(H - 1)), a = tone(near(vec2(float(max(q.x - 1, 0)), y), u_k)), b = tone(near(vec2(float(q.x), y), u_k)), c = tone(near(vec2(float(min(q.x + 1, W - 1)), y), u_k));' +
      ' vec3 h = pow(clamp(vec3(a, b, c), 0.0, 1.0), vec3(1.25)); return vec4(h.y, u_half * min(8.0, length(vec2(1.0, (h.z - h.x) * u_lift * 0.5))), b, O(ivec2(q.x, int(y))).a > 0.0 ? 1.0 : 0.0); }' });
    out.push({ u: { gap: o.gap, lift: o.lift, most: o.most, full: o.full, rows: o.rows, own: o.own, dark: o.dark, ground: o.ground, ink: o.ink }, body:
      'vec4 fm(ivec2 q){ vec4 o = O(q); if (o.a == 0.0) return o; float j = float(q.y) + 0.5, low = 1e9; vec3 c = u_ground; int a = min(int(u_rows) - 1, int(ceil((j + u_most + u_lift + 1.0) / u_gap))), b = max(0, int(floor((j - u_most - 2.0) / u_gap - 0.5)));' +
      ' for (int r = a; r >= b; r--) { if (j > low) break; vec4 v = S(ivec2(q.x, r)); if (v.w < 0.5) continue; float y0 = (float(r) + 0.5) * u_gap, y = y0 - v.x * u_lift, k = clamp(v.y + 0.5 - abs(j - y), 0.0, 1.0) * u_full;' +
      '  if (k > 0.0) { float l = 0.35 + 0.8 * v.z; vec3 i = u_own > 0.5 ? min(O(ivec2(q.x, clamp(int(floor(y0 + 0.5)), 0, H - 1))).rgb * 1.1 * l + 46.0, vec3(255.0)) : u_dark > 0.5 ? u_ink : u_ink * l; i = mix(c, i, k); c = u_dark > 0.5 ? min(c, i) : max(c, i); }' +
      '  low = min(low, y - v.y); }' +
      ' return vec4(c, o.a); }' });
    return whole(out);
  };
  RECIPES.ownpaper = function (q, W, H) {
    const u = chU(W, H), o = FM._ownPaper(W, H), by = cl(q('shadow', 1), 0, 2.5) * u, out = [], near = chSoft(out, -1, W, H, o.s.k, o.s.r, 3), far = chSoft(out, near.n, near.w, near.h, o.far.k, o.far.r, 3), g = { floats: true, w: near.w, h: near.h };
    let tint = near.n; for (let i = 0; i < 3; i++) { tint = chBox(out, tint, o.tint, false, g); tint = chBox(out, tint, o.tint, true, g); }
    out.push({ s: near.n, a: far.n, floats: true, u: { k: [o.s.k, o.s.k * o.far.k] }, body: CH_TONE + chNear('near', 'S') + chNear('far', 'A') +
      'vec4 fm(ivec2 q){ float a = tone(near(vec2(q), u_k.x)), b = tone(far(vec2(q), u_k.y)); return vec4(clamp(0.81 * a + 0.76 * (a - b) + 0.115, 0.0, 0.998)); }' });
    out.push({ a: tint, u: { u: u, n: cl(Math.round(q('sheets', 6)), 3, 10), by: [8 * by, 13 * by], dark: 0.42 * Math.min(1, by / u * 5), e: Math.max(1, Math.round(1.7 * u)), k: o.s.k }, body: CH_NOISE + chNear('tint', 'A') +
      'float lay(vec2 p){ vec2 c = floor(p), f = p - c; ivec2 i = ivec2(c); return mix(mix(S(i).x, S(i + ivec2(1, 0)).x, f.x), mix(S(i + ivec2(0, 1)).x, S(i + ivec2(1, 1)).x, f.x), f.y); }' +
      'vec4 fm(ivec2 q){ vec4 o = O(q); if (o.a == 0.0) return o; vec2 x = vec2(q); float n = u_n, k = min(n - 1.0, floor(S(q).x * n)), to = 18.0 + 225.0 * pow((k + 0.5) / n, 0.92), sh = 1.0;' +
      ' if (u_dark > 0.0) for (float j = k + 1.0; j < n - 0.5; j += 1.0) sh *= 1.0 - u_dark * smoothstep(j / n - 0.022, j / n + 0.055, lay(x - u_by * (0.55 + 0.45 * (j - k))));' +
      ' int e = int(u_e); float rim = k > 0.5 && (S(q - ivec2(0, e)).x * n < k || S(q - ivec2(e, 0)).x * n < k) ? 30.0 : 0.0, f = (noise(x / (2.2 * u_u), 9) - 0.5) * 9.0 + (noise(x / (vec2(14.0, 5.0) * u_u), 8) - 0.5) * 7.0;' +
      ' vec4 m = tint(x, u_k); vec3 c = (m.rgb + 128.0 * m.a) / max(m.a, 0.001); return vec4((to + (c * (to / max(18.0, luma(c))) - to) * 1.32 + rim + f) * sh, o.a); }' });
    return whole(out);
  };
  RECIPES.ownbricks = function (q, W, H) {
    const s = Math.max(4, Math.min(W, H) / cl(q('across', 40), 14, 110)), w = Math.ceil(W / s), h = Math.ceil(H / s);
    return whole([{ w: w, h: h, u: { s: s }, body:
      'vec3 toy(vec3 c){ c /= 255.0; float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), d = mx - mn, l = (mx + mn) * 0.5, s = d > 0.0 ? d / (1.0 - abs(2.0 * l - 1.0) + 0.000001) : 0.0, h = 0.0;' +
      ' if (d > 0.0) h = mod(mx == c.r ? (c.g - c.b) / d + 6.0 : mx == c.g ? (c.b - c.r) / d + 2.0 : (c.r - c.g) / d + 4.0, 6.0);' +
      ' h = mod(floor(h / 6.0 * 20.0 + 0.5), 20.0) * 0.3; s = d < 0.07 ? 0.0 : min(1.0, floor(s * 5.0 + 0.5) / 4.0) * 0.92; l = 0.07 + floor(clamp((l - 0.5) * 1.12 + 0.5, 0.0, 1.0) * 7.0 + 0.5) / 7.0 * 0.87;' +
      ' float k = (1.0 - abs(2.0 * l - 1.0)) * s, x = k * (1.0 - abs(mod(h, 2.0) - 1.0)); vec3 v = h < 1.0 ? vec3(k, x, 0.0) : h < 2.0 ? vec3(x, k, 0.0) : h < 3.0 ? vec3(0.0, k, x) : h < 4.0 ? vec3(0.0, x, k) : h < 5.0 ? vec3(x, 0.0, k) : vec3(k, 0.0, x); return (v + l - k * 0.5) * 255.0; }' +
      'vec4 fm(ivec2 q){ int n = int(ceil(u_s)) + 2; ivec2 a = ivec2(ceil(vec2(q) * u_s - 0.5)) - 1; vec4 s = vec4(0.0); for (int i = 0; i < n * n; i++) { ivec2 p = a + ivec2(i % n, i / n); if (!on(p)) continue; ivec2 c = ivec2(floor((vec2(p) + 0.5) / u_s + 0.0002)); if (c.x != q.x || c.y != q.y) continue; vec4 o = O(p); s += vec4(o.rgb * o.a, o.a) / 255.0; }' +
      ' return s.a > 0.0 ? vec4(toy(s.rgb / s.a), 255.0) : vec4(0.0); }' },
    { u: { s: s, across: w }, body: CH_NOISE +
      'bool same(ivec2 a, int x){ if (x < 0 || x >= int(u_across)) return false; vec3 d = abs(S(a).rgb - S(ivec2(x, a.y)).rgb); return max(d.x, max(d.y, d.z)) < 0.5; }' +
      'vec4 fm(ivec2 q){ vec4 o = O(q); if (o.a == 0.0) return o; vec2 g = (vec2(q) + 0.5) / u_s, c = floor(g + 0.0002), a = g - c, d = a - 0.5; ivec2 i = ivec2(c); float px = 1.0 / u_s, e = 1.1 * px, l = 1.0, add = 0.0; int odd = i.y & 1, run = hash(ivec2(i.y, 7), 1) > 0.5 ? 4 : 2;' +
      ' bool left = (i.x + odd) % run == 0 || !same(i, i.x - 1), right = (i.x + 1 + odd) % run == 0 || !same(i, i.x + 1); if (a.y < e || (left && a.x < e)) add += 26.0; if (a.y > 1.0 - e || (right && a.x > 1.0 - e)) l *= 0.62;' +
      ' float r = length(d), side = (d.x + d.y) / (r * 1.414 + 0.000001), f = length(d - vec2(0.07, 0.09)); if (r > 0.315 && f < 0.345) l *= 1.0 - 0.34 * (1.0 - smoothstep(0.275, 0.365, f));' +
      ' if (r <= 0.315) { float z = smoothstep(0.205, 0.295, r); add += 7.0 + (side < 0.0 ? -46.0 * side * z : 0.0); if (side > 0.0) l *= 1.0 - z * 0.3 * side; }' +
      ' float z = smoothstep(0.315 - px * 0.7, 0.315 + px * 0.7, r); if (z > 0.0 && z < 1.0) l *= 0.93; return vec4(S(i).rgb * l + add, o.a); }' }]);
  };
  RECIPES.oilpaint = function (q, W, H) {
    const strokes = Math.round(q('look', 0)) === 1, mix = cl(q('detail', 0), 0, 1), size = cl(q('radius', 3), 0.5, 40); if (mix >= 1) return [];
    const r = Math.max(1, Math.round(size)), n = (r + 1) * (r + 1), F = { floats: 'full', pad: r }, out = [];
    out.push({ floats: 'full', body: 'vec4 fm(ivec2 q){ vec4 o = O(q); float a = o.a / 255.0; return vec4(o.rgb * a, a); }' });
    const tone = chWin(out, chWin(out, 0, r + 1, 0, false, F), r + 1, 0, true, F);
    out.push({ floats: 'full', body: 'vec4 fm(ivec2 q){ vec4 o = O(q); float a = o.a / 255.0, l = floor(luma(o.rgb) + 0.5); return vec4(l * a, l * l * a, 0.0, 0.0); }' });
    const lum = chWin(out, chWin(out, out.length - 1, r + 1, 0, false, F), r + 1, 0, true, F);
    out.push({ s: tone, a: lum, u: { r: r, least: 0.5 / n, punch: 1 + cl(q('punch', 0.3), 0, 1) * 0.8, mix: strokes ? 0 : mix }, body:
      'vec4 fm(ivec2 q){ vec4 o = O(q), b = vec4(0.0); if (o.a == 0.0) return o; int r = int(u_r); float best = 1e30;' +
      ' for (int k = 0; k < 4; k++) { ivec2 p = q + ivec2((k & 1) * r - r, (k >> 1) * r - r); vec4 c = S(p); if (c.a < u_least) continue; vec2 l = A(p).rg; float v = l.y - l.x * l.x; if (v < best - 0.03) { best = v; b = c; } }' +
      ' if (b.a < u_least) return o; vec3 c = b.rgb / b.a; if (u_punch > 1.0) c = luma(c) + (c - luma(c)) * u_punch; return vec4(c + (o.rgb - c) * u_mix, o.a); }' });
    if (strokes) chStrokes(out, W, H, size, cl(q('bristle', 0.4), 0, 1), mix); return whole(out);
  };
  function chStrokes(out, W, H, rr, bristle, detail) {
    const P = out.length - 1, k = rr < 5 ? 1 : 2, sm = Math.max(1, Math.round(rr / 2 / k)), G = { floats: 'full', w: Math.ceil(W / k), h: Math.ceil(H / k) }, cf = Math.round(20 / rr * 65536);
    out.push(Object.assign({ s: P, u: { k: k }, body: 'vec4 fm(ivec2 q){ int k = int(u_k); vec3 s = vec3(0.0); for (int i = 0; i < k * k; i++) { ivec2 p = q * k + ivec2(i % k, i / k); if (!on(p)) continue;' +
      ' vec2 g = 0.5 * vec2(luma(S(p + ivec2(1, 0)).rgb) - luma(S(p - ivec2(1, 0)).rgb), luma(S(p + ivec2(0, 1)).rgb) - luma(S(p - ivec2(0, 1)).rgb)); s += vec3(g * g, g.x * g.y); } return vec4(s / (u_k * u_k), 0.0); }' }, G));
    for (let i = 0; i < 3; i++) { chBox(out, out.length - 1, sm, false, G); chBox(out, out.length - 1, sm, true, G); }
    out.push(Object.assign({ u: { k: k / rr, by: rr * 1.5 / 7, cell: 20 / rr, calm: 1.2 }, body: 'vec4 fm(ivec2 q){ vec2 u = vec2(q) * u_k; float f = 0.9 + 1.1 * sin(u.x * 0.11 + 1.3 * sin(u.y * 0.07)) * cos(u.y * 0.09), c = cos(f), s = sin(f);' +
      ' vec3 j = S(q).rgb + u_calm * vec3(c * c, s * s, c * s); float n = j.x - j.y, dif = sqrt(n * n + 4.0 * j.z * j.z); if (!(dif > 1e-9)) return vec4(0.0);' +
      ' float hi = sqrt((dif + abs(n)) / (2.0 * dif)), lo = abs(j.z) / (dif * hi); vec2 d = vec2((j.z < 0.0 ? 1.0 : -1.0) * (n < 0.0 ? hi : lo), n < 0.0 ? lo : hi) * (u_by * min(1.0, 0.25 + dif / (j.x + j.y) * 1.2));' +
      ' return trunc(vec4(d, d * u_cell) * 65536.0); }' }, G));
    out.push({ s: P, a: out.length - 1, sheet: chTable('hairs', 1048576, 'oil', T => T.set(FM._oilNoise())), u: { k: k, cf: cf, c0: Math.round(0.5 * cf) % 67108864, rel: bristle * 1.6 / 15 * Math.sqrt(Math.min(1, rr / 5)), detail: detail }, body: CH_ONE +
      'vec4 fm(ivec2 q){ vec4 o = O(q), p = S(q); if (o.a == 0.0) return p; ivec4 d = ivec4(A(q / int(u_k))); ivec2 f = q * 65536 + 32768 - d.xy * 7, u = q * int(u_cf) + int(u_c0) - d.zw * 7;' +
      ' float n = 0.0; for (int i = 0; i < 15; i++) { n += one((((u.y >> 16) & 1023) << 10) | ((u.x >> 16) & 1023)); u += d.zw; }' +
      ' vec4 s = vec4(0.0); for (int i = 0; i < 8; i++) { vec4 c = S(f >> 16); s += vec4(c.rgb * c.a, c.a); f += d.xy * 2; } if (!(s.a > 0.0)) return p;' +
      ' vec3 c = s.rgb / s.a; c += n * u_rel * (0.45 + 0.55 * min(1.0, luma(c) / 160.0)); return vec4(c + (o.rgb - c) * u_detail, p.a); }' });
  }
  const CH_YY = 'float yy(vec3 c){ ivec3 i = ivec3(c); return float((299 * i.r + 587 * i.g + 114 * i.b + 500) / 1000); }';
  RECIPES.cartoon = function (q, W, H, ps, col) {
    const mix = cl(q('mix', 100), 0, 100) / 100, steps = Math.round(cl(q('steps', 4), 2, 12)), wide = cl(q('width', 3), 1, 12) * ps, out = []; if (!(mix > 0)) return [];
    const h = Math.min(16, Math.round(cl(q('smooth', 3), 0, 10) * ps / 2)), thr = cl(q('threshold', 15), 0, 100) * 2.55, F = { floats: 'full', pad: h, zero: true }, F2 = { floats: 'full', pad: h }; let flat = -1;
    for (let i = 0; i < 2 && h >= 1; i++) {
      out.push({ s: flat, floats: 'full', body: 'vec4 fm(ivec2 q){ vec4 o = S(q); float a = o.a / 255.0; return vec4(o.rgb * a, a); }' });
      const tone = chBox(out, chBox(out, out.length - 1, h, false, F), h, true, F2);
      out.push({ s: flat, floats: 'full', body: CH_YY + 'vec4 fm(ivec2 q){ vec4 o = S(q); float a = o.a / 255.0, l = yy(o.rgb); return vec4(l * a, l * l * a, 0.0, 0.0); }' });
      const lum = chBox(out, chBox(out, out.length - 1, h, false, F), h, true, F2);
      out.push({ s: tone, a: lum, b: flat, u: { h: h }, body:
        'vec4 fm(ivec2 q){ vec4 o = B(q), b = vec4(0.0); if (o.a == 0.0) return o; int h = int(u_h); float best = 1e30;' +
        ' for (int k = 0; k < 4; k++) { ivec2 p = q + ivec2((k & 1) * 2 * h - h, (k >> 1) * 2 * h - h); vec4 c = S(p); if (!(c.a > 0.0000001)) continue; vec2 l = A(p).rg / c.a; float v = l.y - l.x * l.x; if (v < best - 0.03) { best = v; b = c; } }' +
        ' return b.a > 0.0 ? vec4(b.rgb / b.a, o.a) : o; }' });
      flat = out.length - 1;
    }
    out.push({ s: flat, floats: true, u: { thr: thr, knee: 24, thin: Math.min(1, wide / 2) }, body: CH_YY +
      'vec2 f(ivec2 q, int x, int y){ vec4 c = S(q + ivec2(x, y)); return vec2(yy(c.rgb) * c.a / 255.0, c.a); }' +
      'vec4 fm(ivec2 q){ vec2 a = f(q, -1, -1), b = f(q, 0, -1), c = f(q, 1, -1), d = f(q, -1, 0), e = f(q, 1, 0), g = f(q, -1, 1), h = f(q, 0, 1), i = f(q, 1, 1), x = (c + 2.0 * e + i) - (a + 2.0 * d + g), y = (g + 2.0 * h + i) - (a + 2.0 * b + c);' +
      ' float m = max(length(vec2(x.x, y.x)), length(vec2(x.y, y.y))) / 4.0, k = clamp((m - u_thr) / u_knee, 0.0, 1.0); return vec4(k * k * (3.0 - 2.0 * k) * u_thin); }' });
    if (wide > 2) [false, true].forEach(down => { const r = (wide - 2) / 2, ri = Math.floor(r); out.push({ floats: true, u: { e: down ? [0, 1] : [1, 0], r: ri, part: r - ri }, body:
      'vec4 fm(ivec2 q){ ivec2 e = ivec2(u_e), a = q - e * (int(u_r) + 1), b = q + e * (int(u_r) + 1); int r = int(u_r); float m = 0.0; for (int k = -r; k <= r; k++) m = max(m, S(q + e * k).r); if (on(a)) m = max(m, S(a).r * u_part); if (on(b)) m = max(m, S(b).r * u_part); return vec4(m); }' }); });
    out.push({ s: out.length - 1, a: flat, u: { n: steps, LV: chTab(steps, 12, k => [Math.round((2 * k + 1) * 255 / (2 * steps))]), sat: cl(q('saturation', 120), 0, 200) / 100, ink: ink(col('color', '#000000')), mix: mix }, body: CH_YY +
      'vec4 fm(ivec2 q){ vec4 o = O(q); if (o.a == 0.0) return o; vec3 s = A(q).rgb; float l = luma(s), v = u_LV[(int(yy(s)) * int(u_n)) >> 8].x, e = S(q).r; vec3 c = (s - l) * u_sat; float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), f = 1.0;' +
      ' if (v + hi > 255.0) f = (255.0 - v) / hi; if (v + lo < 0.0) f = min(f, v / -lo); c = v + c * f; c += (u_ink - c) * e; return vec4(o.rgb + (c - o.rgb) * u_mix, o.a); }' });
    return whole(out);
  };
  const CH_FRACTAL = 'float dealt(int x, int y, int s){ uint h = (uint(x) * 374761393u) ^ (uint(y) * 668265263u) ^ (uint(s) * 1274126177u); h = (h ^ (h >> 13)) * 1274126177u; return float(h ^ (h >> 16)) / 4294967295.0; }' +
    'float node(vec2 g){ float sum = 0.0; for (int k = 0; k < int(u_n); k++) { vec4 c = u_oct[k]; ivec3 b = ivec3(u_far[k].xyz); vec2 p = (g * u_step + 0.5) * c.x + c.zw, i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); b.xy += ivec2(i);' +
    ' float v = mix(mix(dealt(b.x, b.y, b.z), dealt(b.x + 1, b.y, b.z), f.x), mix(dealt(b.x, b.y + 1, b.z), dealt(b.x + 1, b.y + 1, b.z), f.x), f.y);' +
    ' if (u_pat > 2.5) { v = 1.0 - abs(v * 2.0 - 1.0); v *= v; } else if (u_pat > 0.5 && u_pat < 1.5) v = abs(v * 2.0 - 1.0); sum += v * c.y; } return clamp((sum - 0.5) * u_con + 0.5, 0.0, 1.0); }';
  RECIPES.fractalnoise = function (q, W, H, ps, col, fm, x) {
    const amt = cl(q('amount', 100), 0, 100) / 100; if (!(amt > 0)) return []; if (!x.p) return null;
    const N = FM._fnField(W, H, x.p, x.t, ps, x.layer), n = N.cells.length, rest = v => v - Math.floor(v);
    return whole([{ u: { step: N.step, end: [N.gw - 2, N.gh - 2], n: n, pat: N.pattern, con: N.contrast, oct: chTab(n, 6, k => [1 / (N.cells[k] * N.ps), N.weights[k] / N.total, rest(N.sx[k]), rest(N.sy[k])]),
      far: chTab(n, 6, k => [Math.floor(N.sx[k]), Math.floor(N.sy[k]), N.seed + k * 1013]), bl: cl(Math.round(q('blend', 0)), 0, 3), amt: amt, lo: ink(col('color', '#000000')), hi: ink(col('color2', '#ffffff')) }, body: CH_FRACTAL +
      'vec4 fm(ivec2 q){ vec4 o = O(q); if (o.a == 0.0) return o; vec2 v = vec2(q) / u_step, c = min(floor(v), u_end), f = v - c, r = vec2(1.0, 0.0);' +
      ' float m = u_step == 1.0 ? node(vec2(q)) : mix(mix(node(c), node(c + r), f.x), mix(node(c + r.yx), node(c + 1.0), f.x), f.y); vec3 s = o.rgb, n = u_lo + (u_hi - u_lo) * m;' +
      ' if (u_bl > 2.5) n = mix(255.0 - 2.0 * (255.0 - s) * (255.0 - n) / 255.0, 2.0 * s * n / 255.0, lessThan(s, vec3(128.0))); else if (u_bl > 1.5) n = 255.0 - (255.0 - s) * (255.0 - n) / 255.0; else if (u_bl > 0.5) n = s * n / 255.0;' +
      ' return vec4(s + (n - s) * u_amt, o.a); }' }]);
  };
  const crumbsText = (cell, first) => cell +
    'vec4 fm(ivec2 q){ vec4 o = O(q); if (o.a == 0.0) return o;' + first +
    ' vec2 P = vec2(q) + 0.5, r = P - u_at; ivec2 i = ivec2(floor(vec2(r.x * u_down.y - r.y * u_down.x, r.y * u_right.x - r.x * u_right.y) / (u_right.x * u_down.y - u_right.y * u_down.x))) - ivec2(u_first) - 1;' +
    ' float near = 1e30, past = 1e30, goes = 0.0, cov = 1.0; vec2 b = vec2(0.0), g = vec2(0.0);' +
    ' for (int v = 0; v < 3; v++) for (int u = 0; u < 3; u++) { vec4 c = cell(i + ivec2(u, v)); vec2 d = P - c.xy; float e = d.x * d.x * u_far.x + 2.0 * d.x * d.y * u_far.y + d.y * d.y * u_far.z;' +
    ' if (c.z >= u_front) { if (e < near) { near = e; b = c.xy; goes = c.z; } } else if (e < past) { past = e; g = c.xy; } }' +
    ' if (near > 1e29) return vec4(o.rgb, 0.0);' +
    ' if (past < 1e29) { vec2 x = g - b; cov = 0.5 + (past - near) / (2.0 * length(vec2(x.x * u_far.x + x.y * u_far.y, x.x * u_far.y + x.y * u_far.z))); if (cov <= 0.0) return vec4(o.rgb, 0.0); }' +
    ' if (u_glow > 0.0 && goes - u_front < 0.045) { float h = 1.0 - (goes - u_front) / 0.045, k = u_glow * h * h, w = k * k * 0.45; o.rgb += (u_em + (255.0 - u_em) * w - o.rgb) * k; }' +
    ' return vec4(o.rgb, o.a * min(cov, 1.0)); }', CH_CRUMBS = crumbsText('vec4 cell(ivec2 q){ int c = q.y * int(u_nx) + q.x; return T(ivec2(c & 1023, c >> 10)); }', '');
  const CH_PIECES = 'vec4 put(int k){ return T(ivec2(k & 1023, k >> 10)); }' +
    'vec4 box(int i){ vec4 a = put(2 * i); float r = max(a.z, 0.5) + 1.0; return a.w < 0.0 ? vec4(floor(a.xy - r), ceil(a.xy + r)) : vec4(a.x - a.z, floor(a.y - a.z), a.x + a.z, ceil(a.y + a.z) + 1.0); }' +
    'vec4 fm(ivec2 q, int i){ vec4 a = put(2 * i), b = put(2 * i + 1); vec2 d = vec2(q) + 0.5 - a.xy; float r = a.z;' +
    ' if (a.w < 0.0) return vec4(b.rgb, b.a * (r < 0.62 ? min(1.0, 3.14159265 * r * r) * max(0.0, 1.0 - abs(d.x)) * max(0.0, 1.0 - abs(d.y)) : clamp(r + 0.5 - length(d), 0.0, 1.0)));' +
    ' int s = int(u_base) + int(a.w) * 10; vec4 e = put(s), f = put(s + 1), c = vec4(0.0); float t = 1.0; for (int z = 2; z < 10; z++) { vec3 n = put(s + z).xyz; t = min(t, n.z + 0.5 - dot(d, n.xy)); } if (t <= 0.0) return vec4(0.0);' +
    ' vec2 p = f.xy + vec2(d.x * e.x + d.y * e.y, d.y * e.x - d.x * e.y) / e.z;' +
    ' if (u_fine > 0.5) { vec2 g = p - 0.5, m = floor(g), w = g - m; for (int z = 0; z < 4; z++) { ivec2 k = ivec2(z & 1, z >> 1), at = ivec2(m) + k; if (!on(at)) continue; vec4 v = O(at); float l = (k.x == 1 ? w.x : 1.0 - w.x) * (k.y == 1 ? w.y : 1.0 - w.y) * v.a; c += vec4(v.rgb * l, l); } if (c.a <= 0.0) return vec4(0.0); c.rgb /= c.a; }' +
    ' else { ivec2 at = ivec2(floor(p)); if (on(at)) c = O(at); if (c.a == 0.0) return vec4(0.0); }' +
    ' if (f.z > 0.0) c.rgb += (b.rgb - c.rgb) * f.z; return vec4(c.rgb * e.w, b.a * c.a / 255.0 * t); }';
  const CH_SUMS = 'vec4 fm(ivec2 q){ bool up = q.y == 0; int n = up ? H : W; float s = 0.0; if (q.x < (up ? W : H)) for (int k = 0; k < n; k++) s += O(up ? ivec2(q.x, k) : ivec2(k, q.x)).a; return vec4(s); }';
  const CH_SEEN = 'vec4 fm(ivec2 q){ int nx = int(u_nx), n = int(u_look), f = int(u_rows), j = q.y - int(u_ny); if (j < 0) { int c = q.y * nx + q.x; ivec2 at = ivec2(floor(T(ivec2(c & 1023, c >> 10)).xy)); return on(at) ? O(at) : vec4(0.0); }' +
    ' vec4 s = vec4(0.0); for (int v = 0; v < n; v++) for (int w = 0; w < n; w++) { ivec2 at; if (u_flat > 0.5) { int a = q.x * n + w, b = j * n + v; at = ivec2(int(T(ivec2(a & 1023, f + (a >> 10))).x), int(T(ivec2(b & 1023, f + (b >> 10))).y)); }' +
    ' else at = ivec2(floor(u_at + (float(q.x) + u_first.x + (float(w) + 0.5) / u_look) * u_right + (float(j) + u_first.y + (float(v) + 0.5) / u_look) * u_down));' +
    ' if (on(at)) { vec4 c = O(at); s += vec4(c.rgb * c.a, c.a); } } return s; }';
  const seenU = o => ({ nx: o.nx, ny: o.ny, look: o.look, rows: o.rows, flat: o.flat, at: o.at, first: o.first, right: o.right, down: o.down }), piecesU = D => ({ base: D.base, fine: D.fine }),
    crumbsU = D => ({ nx: D.nx, first: D.first, at: D.at, right: D.right, down: D.down, far: D.far, front: D.front, glow: D.glow, em: D.em });
  const DUST_OWN = (() => { const z2 = [0, 0], z3 = [0, 0, 0], z = { nx: 0, ny: 0, look: 0, rows: 0, flat: 0, at: z2, first: z2, right: z2, down: z2, far: z3, front: 0, glow: 0, em: z3, base: 0, fine: 0 };
    return [{ to: 'F', body: CH_SUMS }, { to: 'F', u: seenU(z), body: CH_SEEN }, { to: 'L', u: crumbsU(z), body: CH_CRUMBS }, { over: true, u: piecesU(z), body: CH_PIECES }]; })();
  const CH_HASH = 'float hsh(int i, int j, int k){ uint h = uint(i + 1013) * 374761393u + uint(j + 2017) * 668265263u + uint(k + 1) * 2246822519u + uint(int(u_seed) + 1) * 2654435761u;' +
    ' h = (h ^ (h >> 15)) * 2246822519u; h = (h ^ (h >> 13)) * 3266489917u; return float(h ^ (h >> 16)) / 4294967296.0; }' +
    'float vn(vec2 p, float L, int k){ p /= L; vec2 i = floor(p), f = p - i; ivec2 c = ivec2(i); f = f * f * (3.0 - 2.0 * f); return mix(mix(hsh(c.x, c.y, k), hsh(c.x + 1, c.y, k), f.x), mix(hsh(c.x, c.y + 1, k), hsh(c.x + 1, c.y + 1, k), f.x), f.y); }';
  const CH_CRUMB = CH_HASH + 'vec3 crumb(ivec2 q){ int i = q.x + int(u_first.x), j = q.y + int(u_first.y); vec2 P = vec2(float(i), float(j)) + 0.5 + (vec2(hsh(i, j, 0), hsh(i, j, 1)) - 0.5) * 0.76, X = P * u_gp;' +
    ' float n = vn(X, 330.0, 10) * 0.46 + vn(X, 118.0, 11) * 0.3 + vn(X, 40.0, 12) * 0.24; return vec3(u_at + P.x * u_right + P.y * u_down, u_side.w > 0.0 ? n : (n + hsh(i, j, 2) * 0.06) / 1.06); }' +
    'float held(vec2 p){ ivec2 q = ivec2(floor(p)); return on(q) ? O(q).a : 0.0; }';
  const CH_DEALT = CH_CRUMB + 'vec4 fm(ivec2 q){ ivec4 v = ivec4(0); for (int k = 0; k < 8; k++) { ivec2 c = ivec2(q.x * 8 + k, q.y); if (c.x >= int(u_nx)) break; vec3 a = crumb(c);' +
    ' if (held(a.xy) > 0.0) v += ivec4(equal(ivec4(k >> 1), ivec4(0, 1, 2, 3))) * ((min(int(a.z * 1024.0), 1023) + 1) << (11 * (k & 1))); } return vec4(v); }';
  const CH_CELLS = CH_ONE + CH_CRUMB + 'vec4 fm(ivec2 q){ vec3 a = crumb(q); float z = a.z * 1024.0, b = min(floor(z), 1023.0), n = mix(one(int(b)), one(int(b) + 1), min(1.0, z - b));' +
    ' if (u_side.w > 0.0) { vec2 X = u_at + (float(q.x) + u_first.x) * u_right + (float(q.y) + u_first.y) * u_down, l = min(u_right, 0.0) + min(u_down, 0.0), h = max(u_right, 0.0) + max(u_down, 0.0), m = (max(X + l, u_box.xy) + min(X + h, u_box.zw)) / 2.0;' +
    ' n = (clamp(dot(m, u_side.xy) + u_side.z, 0.0, 1.0) * 0.72 + n * 0.28 + hsh(q.x + int(u_first.x), q.y + int(u_first.y), 2) * 0.11) / 1.11; } return vec4(a.xy, n, held(a.xy)); }';
  const CH_ROWS = 'vec4 fm(ivec2 q){ vec2 m = vec2(1.0, 0.0); for (int k = 0; k < int(u_nx); k++) { vec4 c = S(ivec2(k, q.y)); if (c.w > 0.0) m = vec2(min(m.x, c.z), max(m.y, c.z)); } return vec4(m, 0.0, 0.0); }';
  const CH_ALL = 'vec4 fm(ivec2 q){ vec2 m = vec2(1.0, 0.0); for (int k = 0; k < int(u_ny); k++) { vec2 c = S(ivec2(0, k)).xy; m = vec2(min(m.x, c.x), max(m.y, c.y)); } return vec4(m, 0.0, 0.0); }';
  const CH_ENDS = 'vec2 ends(){ vec2 m = u_side.w > 0.0 ? A(ivec2(0)).xy : vec2(0.0, 1.0); return m.y > m.x ? m : vec2(0.0, 1.0); } float moment(vec4 c, vec2 m){ return clamp((c.z - m.x) / (m.y - m.x), 0.0, 1.0); }';
  const CH_CRUMBS2 = crumbsText(CH_ENDS + 'vec2 fmM; vec4 cell(ivec2 q){ vec4 c = S(q); return vec4(c.xy, moment(c, fmM), 0.0); }', ' fmM = ends();');
  const AROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].map(o => 'side(q, me.xy, ivec2(' + o + '), t, k)');
  const layText = shapes => CH_HASH + CH_ENDS + (shapes ? 'vec2 side(ivec2 q, vec2 c, ivec2 o, vec2 t, float k){ ivec2 p = q + o; vec2 x = p.x >= 0 && p.y >= 0 && p.x < int(u_nx) && p.y < int(u_ny) ? S(p).xy - c : float(o.x) * u_right + float(o.y) * u_down,' +
    ' d = normalize(vec2(x.x * u_far.x + x.y * u_far.y, x.x * u_far.y + x.y * u_far.z)); return vec2(d.x * t.x - d.y * t.y, d.x * t.y + d.y * t.x) / (dot(x, d) * 0.5 * k + 0.5); }' : '') +
    'vec3 speck(vec2 X, float r, vec3 ink, float a){ fmWho = vec4(u_at + X * u_s, r, a); fmInk = vec4(ink, 0.0); return vec3(fmWho.xy, r < 0.62 ? 1.0 : r + 0.5); }' +
    'vec3 lay(int n){ int parts = int(u_parts), c = n / parts, z = n - c * parts, w = int(u_nx); ivec2 q = ivec2(c % w, c / w); vec4 me = S(q); if (me.w == 0.0) return vec3(0.0);' +
    ' float a = (u_front - moment(me, ends())) / u_life, b = 1.0 - a; if (a <= 0.0 || b <= 0.0) return vec3(0.0);' +
    ' int i = q.x + int(u_first.x), j = q.y + int(u_first.y); float u = a * (0.4 + 0.6 * a), go = u_dist * u * (0.3 + 1.05 * hsh(i, j, 3)), th = u_way + (hsh(i, j, 4) * 2.0 - 1.0) * u_spread, L = 120.0 + u_dist * 0.45;' +
    ' vec2 X = (me.xy - u_at) / u_s, e = vec2(cos(th), sin(th)), f = X + e * go * 0.6, air = (vec2(vn(f, L, 20), vn(f, L, 22)) - 0.5) * 2.0 + (vec2(vn(f, L * 0.36, 21), vn(f, L * 0.36, 23)) - 0.5) * 0.8;' +
    ' float heat = u_glow * b * b * b * b, a0 = me.w / 255.0; vec3 hot = u_em + (255.0 - u_em) * (heat * heat * 0.45), own = O(ivec2(floor(me.xy))).rgb; own += (hot - own) * heat;' +
    ' if (z > 0) { int o = 26 + 4 * z; float h = hsh(i, j, o + 3), uu = a * (0.55 + 0.45 * a) * u_dist, t = u_way + (hsh(i, j, o + 1) * 2.0 - 1.0) * (u_spread + 0.16);' +
    ' return speck(X + (vec2(hsh(i, j, o + 2), h) - 0.5) * u_gp * u_grow + vec2(cos(t), sin(t)) * uu * (0.55 + 1.25 * hsh(i, j, o)) + air * uu * 0.62, (0.55 + 0.95 * h) * clamp(u_gp * 0.12, 0.75, 2.6) * u_s * (1.0 - a * 0.55), own, a0 * pow(b, 0.9) * 0.9); }' +
    ' float h4 = hsh(i, j, 6), k = pow(b, 0.35 + 1.9 * h4 * h4), al = min(1.0, pow(b, 0.8) * 1.35); X += e * go + air * (u_dist * u * 0.55);' + (shapes ? ' if (u_size * k < 2.6)' : '') + ' return speck(X, 0.564 * u_size * k, own, al * a0);' +
    (shapes ? ' float ph = (hsh(i, j, 5) * 2.0 - 1.0) * 2.4 * a; vec2 t = vec2(cos(ph), sin(ph)); fmWho = vec4(u_at + X * u_s, -1.0 - 0.16 * sqrt(a) * sin(ph * 1.7 + hsh(i, j, 7) * 6.283), al); fmInk = vec4(hot, heat); fmFrom = vec4(me.xy, t / k);' +
      [0, 1, 2, 3].map(m => ' fmSide[' + m + '] = vec4(' + AROUND[2 * m] + ', ' + AROUND[2 * m + 1] + ');').join('') + ' return vec3(fmWho.xy, u_long * 1.1 * k + 1.0);' : '') + ' }';
  const dotText = shapes => 'vec4 fm(ivec2 q){ vec2 d = vec2(q) + 0.5 - fmWho.xy; float r = fmWho.z;' + (shapes ? ' if (r >= 0.0)' : '') + ' return vec4(fmInk.rgb, fmWho.w * (r < 0.62 ? min(1.0, 3.14159265 * r * r) * max(0.0, 1.0 - abs(d.x)) * max(0.0, 1.0 - abs(d.y)) : clamp(r + 0.5 - length(d), 0.0, 1.0)));' +
    (shapes ? ' float t = 1.0; vec4 v;' + [0, 1, 2, 3].map(m => ' v = fmSide[' + m + ']; t = min(t, min((1.0 - dot(d, v.xy)) / length(v.xy), (1.0 - dot(d, v.zw)) / length(v.zw)));').join('') + ' if (t <= 0.0) return vec4(0.0);' +
      ' ivec2 at = ivec2(floor(fmFrom.xy + vec2(d.x * fmFrom.z + d.y * fmFrom.w, d.y * fmFrom.z - d.x * fmFrom.w))); vec4 c = on(at) ? O(at) : vec4(0.0); return vec4((c.rgb + (fmInk.rgb - c.rgb) * fmInk.a) * -r, fmWho.w * c.a / 255.0 * t);' : '') + ' }';
  const SMALL = 14, dotsOf = [false, true].map(s => ({ dots: true, carry: ['vec4 fmWho', 'vec4 fmInk'].concat(s ? ['vec4 fmFrom', 'vec4 fmSide[4]'] : []), lay: layText(s), body: dotText(s) }));
  let _dealt = 0;
  function smallU(o) {
    const B = o.box, at = B ? o.along(B.x, B.y) : 0, a = B ? (o.along(B.x + B.w, B.y) - at) / B.w : 0, b = B ? (o.along(B.x, B.y + B.h) - at) / B.h : 0;
    return { nx: o.nx, ny: o.ny, first: o.first, at: o.at, right: o.right, down: o.down, far: o.far, gp: o.gp, grow: o.grow, s: o.s, seed: o.seed, front: o.front, life: o.life, dist: o.dist, way: o.way, spread: o.spread, glow: o.glow, em: o.em,
      size: o.size, long: o.long, parts: o.gp >= 4 ? 3 : 1, side: [a, b, at - a * B0(B, 'x') - b * B0(B, 'y'), B ? 1 : 0], box: B ? [B.x, B.y, B.x + B.w, B.y + B.h] : [0, 0, 0, 0] };
  }
  const B0 = (B, k) => B ? B[k] : 0, SMALL_U = (() => { const z = [0, 0], y = [0, 0, 0]; return smallU({ nx: 0, ny: 0, first: z, at: z, right: z, down: z, far: y, gp: 0, grow: 0, s: 0, seed: 0, front: 0, life: 0, dist: 0, way: 0, spread: 0, glow: 0, em: y, size: 0, long: 0, box: null }); })();
  const smallOwn = (swept, shapes) => [{ to: 'F', body: CH_SUMS }, { to: 'F', body: CH_DEALT }, { to: 'F', body: CH_CELLS }].concat(swept ? [{ to: 'F', from: 'foo', body: CH_ROWS }, { to: 'F', from: 'foo', body: CH_ALL }] : [], [{ to: 'L', from: 'ffo', body: CH_CRUMBS2 }, dotsOf[+shapes]]).map(P => P.body === CH_SUMS ? P : Object.assign({ u: SMALL_U }, P));
  const canSmall = o => o.gp < SMALL && Math.max(o.nx, o.ny) <= _maxSize && o.nx * o.ny < LARGE && 2 * Math.max(o.long * 1.1 + 1, 4 * o.s + 0.5) < _dot;
  function smallDust(o, ask) {
    const u = smallU(o), w = Math.ceil(o.nx / 8), told = ask({ w: w, h: o.ny, u: u, body: CH_DEALT }), n = new Float64Array(2048);
    for (let i = 0, e = w * o.ny * 4; i < e; i++) { const v = told[i] | 0; if (v) { n[v & 2047]++; n[v >> 11]++; } }
    n[0] = 0; for (let q = 0; q < 1024; q++) n[q + 1] += n[q];
    const L = [{ floats: 'full', w: o.nx, h: o.ny, sheet: chTable('dealt', 1025, ++_dealt, T => { for (let q = 0; q <= 1024; q++) T[q] = n[1024] ? n[q] / n[1024] : q / 1024; }), u: u, body: CH_CELLS }];
    if (o.box) L.push({ floats: 'full', w: 1, h: o.ny, u: u, body: CH_ROWS }, { floats: 'full', w: 1, h: 1, u: u, body: CH_ALL });
    L.push({ s: 0, a: o.box ? 2 : 0, u: u, body: CH_CRUMBS2, over: Object.assign({ n: o.nx * o.ny * u.parts, u: u }, dotsOf[+(o.size >= 2.6)]) });
    return whole(L);
  }
  const asks = () => { const g = FM._noGL ? null : gl(); return !!(g && _two && deep(g)); };
  function dust(cv, W, H, ps, x, ask) {
    const table = (data, k) => ({ w: 1024, h: Math.ceil(Math.max(1, k) / 1024), data: data }); let own = null;
    const D = FM._dustPlan(ask ? { sums: () => ask({ w: Math.max(W, H), h: 2, body: CH_SUMS }), cells: (o, data, rows) => ask({ w: o.nx, h: o.look ? 2 * o.ny : o.ny, sheet: { w: 1024, h: rows, data: data }, u: seenU(o), body: CH_SEEN }), grid: o => canSmall(o) && !!(own = o) }
      : cv.getContext('2d').getImageData(0, 0, W, H).data, W, H, x.p, x.t, ps, x.layer, x.scene, x.fx, x.ox, x.oy); if (!D) return []; if (own) return smallDust(own, ask);
    return whole([{ sheet: table(D.cells, D.N), u: crumbsU(D), body: CH_CRUMBS, over: { n: D.n, sheet: table(D.things, D.room), u: piecesU(D), body: CH_PIECES } }]);
  }
  const CH_TEAR = CH_ONE +
    'float grid(vec2 g, int from){ vec2 c = floor(g), f = g - c; f = f * f * (3.0 - 2.0 * f); int w = int(u_gw), i = from + int(c.y) * w + int(c.x); return mix(mix(one(i), one(i + 1), f.x), mix(one(i + w), one(i + w + 1), f.x), f.y); }' +
    'vec4 fm(ivec2 q){ vec4 o = O(q); vec2 g = vec2(q) * u_inv, by = u_by; float n = grid(g, 0); if (u_side.w > 0.0) n = n * 0.35 + clamp(dot(vec2(q), u_side.xy) + u_side.z, 0.0, 1.0) * 0.65;' +
    ' float e = (u_front - n) / u_soft; if (e <= 0.0) return o; if (e >= 1.0) return vec4(o.rgb, 0.0);' +
    ' if (u_way.y > 0.0) { float a = u_way.x + (grid(g, int(u_apart)) - 0.5) * 2.0 * u_way.y; by = vec2(cos(a), sin(a)); }' +
    ' vec4 s = O(ivec2(floor(vec2(q) - by * (e * e * u_dist) + 0.5))); return vec4(s.rgb + (u_em - s.rgb) * (u_glow * 4.0 * e * (1.0 - e)), s.a * (1.0 - e)); }';
  function sideOf(sweep, ang, T, W, H) {
    const L = Math.max(W, H), ends = (o, n) => { let a = 0, b = n - 1; while (a < n && !(T[(o + a) * 4] > 0)) a++; if (a === n) return [0, n]; while (!(T[(o + b) * 4] > 0)) b--; return [a, b + 1 - a]; }, [x, w] = ends(0, W), [y, h] = ends(L, H);
    if (sweep < 5) return sweep === 1 ? [1 / w, 0, -x / w, 1] : sweep === 2 ? [-1 / w, 0, 1 + x / w, 1] : sweep === 3 ? [0, 1 / h, -y / h, 1] : [0, -1 / h, 1 + y / h, 1];
    const ax = -Math.cos(ang), ay = -Math.sin(ang), lo = Math.min(0, ax * w) + Math.min(0, ay * h), span = Math.abs(ax * w) + Math.abs(ay * h);
    return [ax / span, ay / span, -(x * ax + y * ay + lo) / span, 1];
  }
  RECIPES.dispersion = function (q, W, H, ps, col, fm, x) {
    const prog = cl(q('progress', 0.45), 0, 1), sweep = Math.round(q('sweep', 0)); if (prog <= 0) return [];
    if (Math.round(q('look', 0)) === 1) return x.p ? { length: 1, reads: !asks(), own: q('scale', 26) < SMALL && asks() ? smallOwn(sweep >= 1 && sweep <= 5, Math.max(2, q('scale', 26)) * ps >= 2.6) : DUST_OWN, late: (cv, ask) => dust(cv, W, H, ps, x, ask) } : null;
    const seed = cl(Math.round(q('seed', 0)), 0, 999), scat = cl(q('scatter', 0), 0, 100) / 100, swept = sweep >= 1 && sweep <= 5; if (swept && !asks()) return null;
    const soft = Math.max(0.05, q('softness', 0.35)), inv = 1 / Math.max(2, q('scale', 26) * ps), gw = Math.ceil(W * inv) + 2, gh = Math.ceil(H * inv) + 2, a = q('direction', 0) * Math.PI / 180; if (!(gw * gh < 700000)) return null;
    const n = gw * gh, sheet = chTable('dispersion', scat > 0 ? 2 * n : n, [gw, gh, seed, scat > 0].join(' '), T => FM._dispersionNumbers(T, n, seed, scat > 0));
    const tear = side => ({ to: 'L', sheet: sheet, body: CH_TEAR, u: { gw: gw, inv: inv, front: prog * (1 + soft), soft: soft, by: [Math.cos(a), Math.sin(a)], dist: Math.max(0, q('distance', 90) * ps), glow: cl(q('glow', 0.6), 0, 1),
      em: ink(col('color', '#ff9a3c')), side: side, way: [a, scat * Math.PI], apart: n } }), none = tear([0, 0, 0, 0]);
    return swept ? { length: 1, own: [{ to: 'F', body: CH_SUMS }, none], late: (cv, ask) => whole([tear(sideOf(sweep, a, ask({ w: Math.max(W, H), h: 2, body: CH_SUMS }), W, H))]) } : whole([none]);
  };
  const MIN_PX = 40000;
  const NEEDS_SMOOTH = { zoomblur: 1, spinblur: 1, spinstreaks: 1, linstreaks: 1, zoomstreaks: 1, radialshadow: 1, lensblur: 1 };

  const isNum = v => typeof v === 'boolean' || (typeof v === 'number' ? isFinite(v) : Array.prototype.every.call(v, isFinite));
  const sound = P => (!P.u || Object.keys(P.u).every(k => isNum(P.u[k]))) && (!P.over || sound(P.over));
  const PLACE_ROOM = [960, 480, 208, 120], PLACE_KEEP = 48e6, PLACE_MOST = 6;
  const placeText = (kinds, room) => ['#version 300 es', 'precision highp float; precision highp int; precision highp sampler2D;',
    'uniform sampler2D fmC; uniform vec4 fmT[' + room + ']; uniform ivec2 fmN; uniform int fmAt[' + (kinds.length || 1) + ']; uniform vec4 fmP, fmS; out vec4 fmInk0;',
    'vec4 row(int s, int c){ return fmT[s * fmN.y + c]; }',
    'vec2 go(vec4 a, vec4 b, vec2 p){ return vec2(dot(a.xy, p) + a.z, dot(b.xy, p) + b.z); }',
    'vec4 L0(vec2 p, int s){ vec2 u = go(row(s, 2), row(s, 3), p), d = min(u, fmS.xy - u); float k = fmS.z < 0.0 ? 1.0 : clamp(min(d.x, d.y) * fmS.z + 0.5, 0.0, 1.0); return k > 0.0 ? textureLod(fmC, u / fmS.xy, fmS.w) * k : vec4(0.0); }'
  ].concat(kinds.split('').map((k, i) => 'vec4 L' + (i + 1) + '(vec2 p, int s){ int c = fmAt[' + i + ']; ' + (k === 'T'
    ? 'vec4 b = row(s, c), g = row(s, c + 1), h = row(s, c + 2), v = vec4(0.0); vec2 o = p - b.xy, e = b.zw - o, n = floor(o / g.xy), m = min(vec2(h.z), b.zw * 0.25) * step(0.5, h.xy); bool own = o.x >= 0.0 && o.y >= 0.0 && e.x > 0.0 && e.y > 0.0;' +
      ' for (int k = own ? 0 : 1; k < 2; k++) { vec2 u = o; float f = 1.0; if (k > 0) { if (own) { if (v.a > 0.998) break; n = step(e, m) - step(o, m); } n *= step(0.5, h.xy); vec2 r = abs(n); if (own && r.x + r.y < 0.5) break;' +
      ' u = o - n * g.xy; if (r.x > h.x || r.y > h.y || (!own && (u.x < 0.0 || u.y < 0.0 || u.x >= b.z || u.y >= b.w))) break; if (g.z > 0.5) u = mix(u, b.zw - u, mod(r, 2.0)); u = clamp(u, m, b.zw - m);' +
      ' if (g.w < 1.0) f = pow(max(g.w, 1e-6), max(r.x, r.y)); } v += L' + i + '(b.xy + u, s) * f * (1.0 - v.a); } return v; }'
    : 'int n = int(row(s, c).x + 0.5); vec4 o = vec4(0.0); for (int i = 0; i < n; i++) { vec4 a = row(s, c + 1 + 2 * i), v = L' + i + '(go(a, row(s, c + 2 + 2 * i), p), s) * a.w; o = v + o * (1.0 - v.a); } return o; }')),
  ['void main(){ vec2 q = fmP.xy + vec2(gl_FragCoord.x, fmP.w - gl_FragCoord.y) * fmP.z; vec4 o = vec4(0.0);',
    ' for (int s = 0; s < fmN.x; s++) { vec4 b = row(s, 1); o += L' + kinds.length + '(go(row(s, 0), b, q), s) * b.w; } fmInk0 = o; }']).join('\n');

  const _places = new Map(); let _placeNo = 0, _placeMost = 0, _placeFor = null, _placesOf = null;
  const placesNow = () => { if (_placesOf !== _gl) { _places.clear(); _placesOf = _gl; } return _places; };
  function placeTexture(g, key, w, h) {
    let e = _places.get(key);
    if (e && (e.w !== w || e.h !== h)) { g.deleteTexture(e.t); _places.delete(key); e = null; }
    if (!e) {
      let all = w * h * 4; _places.forEach(x => { all += x.w * x.h * 4; });
      Array.from(_places).sort((a, b) => a[1].at - b[1].at).forEach(q => { if (all > PLACE_KEEP || _places.size >= PLACE_MOST) { all -= q[1].w * q[1].h * 4; g.deleteTexture(q[1].t); _places.delete(q[0]); } });
      e = { t: texture(g), w: w, h: h, line: '', at: 0, made: false, small: false }; _places.set(key, e);
    }
    return e;
  }
  function placeRoom() {
    const g = FM._noGL ? null : gl(); if (!g || !_two) return 0;
    if (_placeFor !== g) { _placeFor = g; _placeMost = 0; }
    if (!_placeMost) { const has = (g.getParameter(g.MAX_FRAGMENT_UNIFORM_VECTORS) || 224) - 12; _placeMost = PLACE_ROOM.find(r => r <= has) || 0; }
    return _placeMost;
  }
  const placeProgram = (g, kinds, room) => { const key = 'places\u001f' + kinds + '\u001f' + room; return _progs.get(key) || begin(g, key, VS3, placeText(kinds, room), [], ['fmC', 'fmT', 'fmN', 'fmAt', 'fmP', 'fmS']); };
  function placesSoon(kinds) { const room = placeRoom(); if (room > 0 && !(_gl.isContextLost && _gl.isContextLost())) try { placeProgram(_gl, kinds, room); } catch (e) {} }
  function places(J, soon) {
    if (FM._noGL) return no('disabled by FM._noGL');
    let g = gl(); if (g && g.isContextLost && g.isContextLost()) { reset(); g = gl(); }
    if (!g) return no(_stats.reason);
    if (!_two) return no('needs WebGL2');
    const room = placeRoom();
    if (J.n * J.each > room) return no('more places than the chip has room for');
    if (!J.nums.every(isFinite)) return no('a number that is none');
    try {
      const p = placeProgram(g, J.kinds, room);
      if (!settled(g, p, soon)) return no('still compiling');
      let e = placesNow().get(J.key); const cv = e && e.line && e.line === J.line ? null : J.draw(), w = cv ? cv.width : e.w, h = cv ? cv.height : e.h;
      if (Math.max(J.W, J.H, w, h) > _maxSize) return no('bigger than the chip takes');
      if (_cv.width !== J.W || _cv.height !== J.H) { _cv.width = J.W; _cv.height = J.H; }
      g.activeTexture(g.TEXTURE0);
      if (cv) e = placeTexture(g, J.key, w, h);
      e.at = ++_placeNo; g.bindTexture(g.TEXTURE_2D, e.t);
      if (cv) {
        if (e.made) g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, g.RGBA, g.UNSIGNED_BYTE, cv); else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, cv);
        e.made = true; e.small = false; e.line = J.line || ''; _stats.sent = (_stats.sent || 0) + 1;
      }
      const lod = J.lod > 0.4 ? J.lod : 0;
      if (lod && !e.small) { g.generateMipmap(g.TEXTURE_2D); e.small = true; }
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, lod ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      g.useProgram(p.prog);
      g.bindBuffer(g.ARRAY_BUFFER, _quad); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
      g.uniform1i(p.at.fmC, 0); g.uniform4fv(p.at.fmT, J.nums); g.uniform2i(p.at.fmN, J.n, J.each); g.uniform1iv(p.at.fmAt, J.at);
      g.uniform4f(p.at.fmP, J.x, J.y, J.px, J.H); g.uniform4f(p.at.fmS, w, h, J.edge || 1, lod);
      g.viewport(0, 0, J.W, J.H); g.drawArrays(g.TRIANGLES, 0, 3); _stats.passes++;
      if (g.isContextLost && g.isContextLost()) { reset(); return no('context lost'); }
      _stats.gpu++;
      return _cv;
    } catch (e) { return no(String(e && e.message || e)); }
  }

  FM.glFx = {
    run: run,
    places: places, placesSoon: placesSoon, placeRoom: placeRoom, byHand: () => _asSoft == null ? _soft : _asSoft, hasPlace: (key, line) => { const e = placesNow().get(key); return !!(e && e.line && e.line === line); },
    quality: quality, qualityNumbers: qualityNumbers, qualityKeep: QL_KEEP, qualityTooMany: tooMany, holds: holds, forget: forget,
    passesFor: function (type, get, W, H, ps, extra) {
      const old = NEEDS_SMOOTH[type] && Math.round(+get('smooth') || 0) !== 1, r = (old ? TWINS : RECIPES)[type]; if (!r) return null;
      const q = (k, d) => { const v = get(k); return v == null || !isFinite(+v) ? d : +v; };
      const col = (k, d) => { const v = get(k); return v == null ? d : v; };
      const x = Object.assign({ t: 0, rate: (k, d, lo, hi) => { const v = q(k, d); return (lo == null ? v : cl(v, lo, hi)) * x.t; }, count: (k, d, lo, hi) => Math.floor(x.rate(k, d, lo, hi)) }, extra);
      const L = r(q, W, H, ps > 0 ? ps : 1, col, x.frameMin, x);
      return LAID[type] ? laid(q, L) : L;
    },
    ask: function (type, W, H, get, ps, extra) {
      if (!RECIPES[type]) return null;
      if (FM._noGL) return no('disabled by FM._noGL');
      const own = NEEDS_SMOOTH[type] && Math.round(+get('smooth') || 0) === 1;
      if (!own && W * H < MIN_PX) return no('below the size floor');
      if (!gl()) return no(_stats.reason);
      if (!own && (_asSoft == null ? _soft : _asSoft)) return no('this browser draws its graphics on the processor');
      const L = this.passesFor(type, get, W, H, ps, extra);
      return L && L.whole && !L.every(sound) ? no('a number that is none') : L;
    },
    draw: function (type, canvas, W, H, get, ps, extra) { const L = this.ask(type, W, H, get, ps, extra); return !L ? null : (L.length ? run(canvas, W, H, L) : canvas); },
    at: function (p, t, layer) {
      const get = k => p[k] == null ? undefined : FM.evalProp(p[k], t);
      const lim = (v, d, lo, hi) => { v = v == null || !isFinite(+v) ? d : +v; return lo == null ? v : cl(v, lo, hi); };
      const sum = how => (k, d, lo, hi) => FM.isAnimated(p[k]) ? how(p[k], 0, t, u => lim(FM.evalProp(p[k], u), d, lo, hi)) : null;
      const far = sum(FM.integrateProp), many = sum(FM.integrateCount);
      return { get: get, extra: { t: t, p: p, layer: layer, frameMin: p._fmFrameMin, rate: (k, d, lo, hi) => { const v = far(k, d, lo, hi); return v == null ? lim(get(k), d, lo, hi) * t : v; },
        count: (k, d, lo, hi) => { const v = many(k, d, lo, hi); return v == null ? Math.floor(t * lim(get(k), d, lo, hi)) : v; } } };
    },
    planFx: function (type, W, H, p, t, ps, layer, scene, fx, ox, oy) { if (!RECIPES[type]) return null; const a = this.at(p, t, layer); Object.assign(a.extra, { scene: scene, fx: fx, ox: ox, oy: oy }); return this.ask(type, W, H, a.get, ps, a.extra); },
    drawFx: function (type, canvas, W, H, p, t, ps, layer) { const L = this.planFx(type, W, H, p, t, ps, layer); return !L ? null : (L.length ? run(canvas, W, H, L) : canvas); },
    release: function () {
      _tables = {}; _told = null; forget(); if (!_gl) return;
      const g = _gl; if (g.isContextLost && g.isContextLost()) { reset(); return; }
      _pool.concat(_sheets, Array.from(placesNow().values())).forEach(x => { if (x.t) g.deleteTexture(x.t); }); _pool = []; _sheets = []; _places.clear();
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, _tex); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      if (_cv.width > 1) { _cv.width = 1; _cv.height = 1; }
    },
    twins: TWINS,
    recipes: RECIPES, needsSmooth: NEEDS_SMOOTH, _fragment: fragment,
    gauss: gauss, half: HALVE,
    stats: function () { return Object.assign({ half: _half, two: _two, full: !!(_two && _gl && deep(_gl)), soft: _soft, textures: _pool.length, bytes: _pool.concat(_sheets).reduce((n, x) => n + x.size, 0) + Array.from(placesNow().values()).reduce((n, x) => n + x.w * x.h * 4, 0) }, _stats); },
    _asSoft: function (v) { _asSoft = v; },
    available: function () { return !FM._noGL && !!gl(); },
    finish: function () { if (_gl) { const b = new Uint8Array(4); _gl.readPixels(0, 0, 1, 1, _gl.RGBA, _gl.UNSIGNED_BYTE, b); } },
    _reset: function () { reset(); _dead = false; _fails = 0; _stats.gpu = 0; _stats.cpu = 0; _stats.passes = 0; _stats.compiled = 0; _stats.reason = ''; }
  };
})();
