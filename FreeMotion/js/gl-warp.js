(function () {
  'use strict';
  const FM = window.FM = window.FM || {};

  const VS =
    'attribute vec2 p; varying vec2 uv;' +
    'void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';

  let _cv = null, _gl = null, _tex = null, _quad = null, _dead = false;
  const _fields = new Map();
  const _progs = new Map();
  const _stats = { gpu: 0, cpu: 0, compiled: 0, lost: 0, chained: 0, chains: 0, reason: '' };
  function gl() {
    if (_dead) return null;
    if (_gl) return _gl;
    try {
      _cv = document.createElement('canvas');
      _gl = _cv.getContext('webgl2', { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false, depth: false, stencil: false })
         || _cv.getContext('webgl',  { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false, depth: false, stencil: false });
      if (!_gl) { _dead = true; _stats.reason = 'no WebGL context'; return null; }
      _cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); _stats.lost++; reset(); }, false);
      _gl.pixelStorei(_gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      _gl.pixelStorei(_gl.UNPACK_FLIP_Y_WEBGL, false);
      _tex = _gl.createTexture();
      _gl.bindTexture(_gl.TEXTURE_2D, _tex);
      _gl.texParameteri(_gl.TEXTURE_2D, _gl.TEXTURE_WRAP_S, _gl.CLAMP_TO_EDGE);
      _gl.texParameteri(_gl.TEXTURE_2D, _gl.TEXTURE_WRAP_T, _gl.CLAMP_TO_EDGE);
      _gl.texParameteri(_gl.TEXTURE_2D, _gl.TEXTURE_MIN_FILTER, _gl.NEAREST);
      _gl.texParameteri(_gl.TEXTURE_2D, _gl.TEXTURE_MAG_FILTER, _gl.NEAREST);
      _quad = _gl.createBuffer();
      _gl.bindBuffer(_gl.ARRAY_BUFFER, _quad);
      _gl.bufferData(_gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), _gl.STATIC_DRAW);
      return _gl;
    } catch (e) { _dead = true; _stats.reason = String(e && e.message || e); return null; }
  }

  function reset() {
    _gl = null; _cv = null; _tex = null; _quad = null; _progs.clear(); _fields.clear();
    _fbo = null; _ping[0] = null; _ping[1] = null; _ppW = 0; _ppH = 0;
  }

  function shader(g, type, src) {
    const s = g.createShader(type);
    g.shaderSource(s, src);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) {
      const log = g.getShaderInfoLog(s);
      g.deleteShader(s);
      throw new Error('warp shader: ' + log);
    }
    return s;
  }
  const PRELUDE = [
    'float reflectInto(float v, float n){',
    '  if (!(n > 1.0)) return 0.0;',
    '  float last = n - 1.0, m = 2.0 * last;',
    '  float q = mod(mod(v, m) + m, m);',
    '  return q > last ? m - q : q;',
    '}',
    'float wReach(float r, float R){',
    '  float u = clamp((R - r) / (0.25 * R), 0.0, 1.0);',
    '  return u * u * (3.0 - 2.0 * u);',
    '}'
  ].join('\n');
  function field(g, p, uni) {
    const f = uni && uni._field; if (!f || !p.u._fieldT) return;
    const by = f.cv || f.data; let t = _fields.get(by); g.activeTexture(g.TEXTURE1);
    try {
      const lay = function () {
        if (f.cv) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, f.cv);
        else if (f.data instanceof Float32Array) { if (!g.RGBA32F) throw new Error('no tables of fractions here'); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, f.w, f.h, 0, g.RGBA, g.FLOAT, f.data); }
        else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, f.w, f.h, 0, g.RGBA, g.UNSIGNED_BYTE, f.data);
      };
      if (t) { g.bindTexture(g.TEXTURE_2D, t); if (f.cv || f.live) lay(); }
      else {
        if (Math.max(f.w, f.h) > g.getParameter(g.MAX_TEXTURE_SIZE)) throw new Error('the field is larger than a texture may be');
        while (_fields.size > 2) { const k = _fields.keys().next().value; g.deleteTexture(_fields.get(k)); _fields.delete(k); }
        t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
        lay(); _fields.set(by, t); _stats.fields = (_stats.fields || 0) + 1;
      }
      g.uniform1i(p.u._fieldT, 1); g.uniform2f(p.u._fieldR, f.w, f.h);
    } finally { g.activeTexture(g.TEXTURE0); }
  }

  function program(g, body, uNames) {
    const key = uNames.join(',') + '\u001f' + body;
    let p = _progs.get(key);
    if (p) return p;
    const decls = uNames.map(n => 'uniform float u_' + n + ';').join('\n');
    const fs = [
      'precision highp float;',
      'varying vec2 uv;',
      'uniform sampler2D src;',
      'uniform vec2 res;',
      'uniform float u_fmChainFlip;',
      'uniform float u_fmEdges;',
      'uniform float u_fmSmooth;',
      'uniform highp sampler2D fmFieldT;', 'uniform vec2 fmFieldR;',
      'vec4 fmField(vec2 c){ return texture2D(fmFieldT, (c + vec2(0.5)) / fmFieldR); }',
      decls,
      PRELUDE,
      'vec4 fmTap(vec2 i){',
      '  if (u_fmEdges < 0.5) i = clamp(i, vec2(0.0), res - vec2(1.0));',
      '  else if (u_fmEdges < 1.5) { if (i.x < 0.0 || i.y < 0.0 || i.x > res.x - 0.5 || i.y > res.y - 0.5) return vec4(0.0); }',
      '  else if (u_fmEdges < 2.5) i = i - res * floor((i + vec2(0.5)) / res);',
      '  else { vec2 p2 = 2.0 * res; i = i - p2 * floor((i + vec2(0.5)) / p2);',
      '         if (i.x > res.x - 0.5) i.x = p2.x - 1.0 - i.x; if (i.y > res.y - 0.5) i.y = p2.y - 1.0 - i.y; }',
      '  vec2 st = (i + vec2(0.5)) / res;',
      '  return texture2D(src, vec2(st.x, abs(u_fmChainFlip - st.y)));',
      '}',
      'vec2 fmC = res * 0.5;',
      'float fmCx = fmC.x, fmCy = fmC.y, fmMaxR = length(fmC);',
      'bool fmGap = false;',
      'vec2 fmWarp(vec2 xy){',
      body,
      '}',
      'void main(){',
      '  vec2 xy = floor(vec2(uv.x * res.x, (1.0 - uv.y) * res.y));',
      '  vec2 w = fmWarp(xy);',
      '  if (fmGap) { gl_FragColor = vec4(0.0); return; }',
      '  if (u_fmSmooth > 0.5) {',
      '    vec2 b = floor(w), f = w - b;',
      '    vec4 c00 = fmTap(b), c10 = fmTap(b + vec2(1.0, 0.0)), c01 = fmTap(b + vec2(0.0, 1.0)), c11 = fmTap(b + vec2(1.0, 1.0));',
      '    c00.rgb *= c00.a; c10.rgb *= c10.a; c01.rgb *= c01.a; c11.rgb *= c11.a;',
      '    vec4 bl = mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);',
      '    gl_FragColor = bl.a > 0.0 ? vec4(bl.rgb / bl.a, bl.a) : vec4(0.0);',
      '    return;',
      '  }',
      '  vec2 s = floor(w);',
      '  if (u_fmEdges > 0.5) { gl_FragColor = fmTap(s); return; }',
      '  s = clamp(s, vec2(0.0), res - vec2(1.0));',
      '  vec2 st = (s + vec2(0.5)) / res;',
      '  gl_FragColor = texture2D(src, vec2(st.x, abs(u_fmChainFlip - st.y)));',
      '}'
    ].join('\n');
    const prog = g.createProgram();
    g.attachShader(prog, shader(g, g.VERTEX_SHADER, VS));
    g.attachShader(prog, shader(g, g.FRAGMENT_SHADER, fs));
    g.linkProgram(prog);
    if (!g.getProgramParameter(prog, g.LINK_STATUS)) {
      const log = g.getProgramInfoLog(prog);
      g.deleteProgram(prog);
      throw new Error('warp link: ' + log);
    }
    const u = { res: g.getUniformLocation(prog, 'res'), src: g.getUniformLocation(prog, 'src'),
                _flip: g.getUniformLocation(prog, 'u_fmChainFlip'),
                _edges: g.getUniformLocation(prog, 'u_fmEdges'), _smooth: g.getUniformLocation(prog, 'u_fmSmooth'),
                _fieldT: g.getUniformLocation(prog, 'fmFieldT'), _fieldR: g.getUniformLocation(prog, 'fmFieldR') };
    uNames.forEach(n => { u[n] = g.getUniformLocation(prog, 'u_' + n); });
    p = { prog: prog, u: u };
    _progs.set(key, p);
    _stats.compiled++;
    return p;
  }
  const MIN_PX = 40000;
  let _fbo = null, _ping = [null, null], _ppW = 0, _ppH = 0;

  function ppTex(g, W, H) {
    if (_ping[0] && _ppW === W && _ppH === H) return true;
    for (let i = 0; i < 2; i++) {
      if (_ping[i]) g.deleteTexture(_ping[i]);
      const tx = g.createTexture();
      g.bindTexture(g.TEXTURE_2D, tx);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, W, H, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      _ping[i] = tx;
    }
    if (!_fbo) _fbo = g.createFramebuffer();
    _ppW = W; _ppH = H;
    g.bindFramebuffer(g.FRAMEBUFFER, _fbo);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, _ping[0], 0);
    const ok = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE;
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    if (!ok) { _stats.reason = 'framebuffer incomplete'; _ppW = 0; }
    return ok;
  }

  FM.glWarp = {
    run: function (srcCanvas, W, H, body, uniforms, samp) {
      if (FM._noGL) { _stats.cpu++; _stats.reason = 'disabled by FM._noGL'; return null; }
      if (!body || !srcCanvas || !(W > 0) || !(H > 0)) { _stats.cpu++; return null; }
      if (W * H < MIN_PX) { _stats.cpu++; _stats.reason = 'below the size floor'; return null; }
      const g = gl();
      if (!g) { _stats.cpu++; return null; }
      try {
        if (g.isContextLost && g.isContextLost()) { reset(); _stats.cpu++; _stats.reason = 'context lost'; return null; }
        const names = [];
        for (const k in uniforms) {
          const v = uniforms[k];
          if (typeof v === 'boolean' || (typeof v === 'number' && isFinite(v))) names.push(k);
        }
        names.sort();
        const p = program(g, body, names);
        if (_cv.width !== W || _cv.height !== H) { _cv.width = W; _cv.height = H; }
        g.useProgram(p.prog);
        g.bindBuffer(g.ARRAY_BUFFER, _quad);
        const loc = g.getAttribLocation(p.prog, 'p');
        g.enableVertexAttribArray(loc);
        g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
        g.activeTexture(g.TEXTURE0);
        g.bindTexture(g.TEXTURE_2D, _tex);
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, srcCanvas);
        g.uniform1i(p.u.src, 0);
        g.uniform2f(p.u.res, W, H);
        g.uniform1f(p.u._flip, 0);
        g.uniform1f(p.u._edges, (samp && samp.edges) || 0);
        g.uniform1f(p.u._smooth, (samp && samp.smooth) || 0);
        for (let i = 0; i < names.length; i++) { const v = uniforms[names[i]]; g.uniform1f(p.u[names[i]], v === true ? 1 : v === false ? 0 : v); }
        field(g, p, uniforms);
        g.viewport(0, 0, W, H);
        g.drawArrays(g.TRIANGLES, 0, 3);
        _stats.gpu++;
        return _cv;
      } catch (e) {
        _stats.cpu++; _stats.reason = String(e && e.message || e);
        return null;
      }
    },
    release: function () { if (_gl) _fields.forEach(function (t) { _gl.deleteTexture(t); }); _fields.clear(); },
    runChain: function (srcCanvas, W, H, passes) {
      if (FM._noGL) { _stats.cpu++; _stats.reason = 'disabled by FM._noGL'; return null; }
      if (!passes || passes.length < 2 || !srcCanvas || !(W > 0) || !(H > 0)) return null;
      if (W * H < MIN_PX) { _stats.reason = 'below the size floor'; return null; }
      const g = gl();
      if (!g) return null;
      try {
        if (g.isContextLost && g.isContextLost()) { reset(); _stats.reason = 'context lost'; return null; }
        if (!ppTex(g, W, H)) return null;
        if (_cv.width !== W || _cv.height !== H) { _cv.width = W; _cv.height = H; }
        g.bindBuffer(g.ARRAY_BUFFER, _quad);
        g.activeTexture(g.TEXTURE0);
        g.bindTexture(g.TEXTURE_2D, _tex);
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, srcCanvas);
        let srcTex = _tex;
        for (let i = 0; i < passes.length; i++) {
          const uni = passes[i].uniforms || {}, names = [];
          for (const k in uni) {
            const v = uni[k];
            if (typeof v === 'boolean' || (typeof v === 'number' && isFinite(v))) names.push(k);
          }
          names.sort();
          const p = program(g, passes[i].body, names);
          const last = (i === passes.length - 1);
          g.bindFramebuffer(g.FRAMEBUFFER, last ? null : _fbo);
          if (!last) g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, _ping[i % 2], 0);
          g.useProgram(p.prog);
          const loc = g.getAttribLocation(p.prog, 'p');
          g.enableVertexAttribArray(loc);
          g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
          g.bindTexture(g.TEXTURE_2D, srcTex);
          g.uniform1i(p.u.src, 0);
          g.uniform2f(p.u.res, W, H);
          g.uniform1f(p.u._flip, i === 0 ? 0 : 1);
          g.uniform1f(p.u._edges, passes[i].edges || 0);
          g.uniform1f(p.u._smooth, passes[i].smooth || 0);
          for (let n = 0; n < names.length; n++) {
            const v = uni[names[n]];
            g.uniform1f(p.u[names[n]], v === true ? 1 : v === false ? 0 : v);
          }
          field(g, p, uni);
          g.viewport(0, 0, W, H);
          g.drawArrays(g.TRIANGLES, 0, 3);
          if (!last) srcTex = _ping[i % 2];
        }
        g.bindFramebuffer(g.FRAMEBUFFER, null);
        _stats.gpu += passes.length;
        _stats.chained += passes.length;
        _stats.chains++;
        return _cv;
      } catch (e) {
        try { g.bindFramebuffer(g.FRAMEBUFFER, null); } catch (_) {}
        _stats.reason = String(e && e.message || e);
        return null;
      }
    },
    stats: function () { return Object.assign({}, _stats); },
    available: function () { return !FM._noGL && !!gl(); },
    _reset: function () { reset(); _dead = false; _stats.gpu = 0; _stats.cpu = 0; _stats.compiled = 0; _stats.chained = 0; _stats.chains = 0; _stats.reason = ''; }
  };
})();
