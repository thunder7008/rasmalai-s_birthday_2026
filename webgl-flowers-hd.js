// v6-detailed-webgl: Unified 4-pass WebGL botanical engine modeled directly after coded-lilies/script.js
// Pipeline: CONN (connecting harp filaments) + PTS (depth-tested 3D-normal-shaded velvet point cloud)
//         + FUZZ (silky edge hair filaments) + GLOW (additive pollen/throat/mist halos)
//         all unified under one GLSL windOffset() breeze!
// Lazy-builds and caches GPU buffers per flower: stargazer, silk, mist, lotus, lycoris.
(function () {
  window.BloomApp = window.BloomApp || {};

  const canvas = document.getElementById("hdFlowerCanvas");
  const gl = canvas.getContext("webgl", {
    antialias: true, alpha: false, depth: true,
    premultipliedAlpha: false, preserveDrawingBuffer: false
  });
  if (!gl) { console.warn("WebGL unavailable for hdFlowerCanvas"); return; }

  // ---------- Math / PRNG helpers (faithful to coded-lilies) ----------
  let seed = 0x5f3759df;
  const srand = (s) => { seed = s | 0; };
  function rand() {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const rnd = (a = 0, b = 1) => a + (b - a) * rand();
  const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

  const addV = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const subV = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const sclV = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dotV = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const crossV = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const normV = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  function makeBasis(axis, upHint) {
    const fwd = normV(axis);
    let hint = upHint || [0, 1, 0];
    if (Math.abs(dotV(fwd, normV(hint))) > 0.92) hint = [1, 0, 0];
    const right = normV(crossV(hint, fwd));
    const up = normV(crossV(fwd, right));
    return { right, up, fwd };
  }
  function bezier3(p0, p1, p2, p3, t) {
    const u = 1 - t, u2 = u * u, u3 = u2 * u, t2 = t * t, t3 = t2 * t;
    return [
      u3 * p0[0] + 3 * u2 * t * p1[0] + 3 * u * t2 * p2[0] + t3 * p3[0],
      u3 * p0[1] + 3 * u2 * t * p1[1] + 3 * u * t2 * p2[1] + t3 * p3[1],
      u3 * p0[2] + 3 * u2 * t * p1[2] + 3 * u * t2 * p2[2] + t3 * p3[2]
    ];
  }
  const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123; return s - Math.floor(s); };
  function vnoise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    return lerp(lerp(hash2(ix, iy), hash2(ix + 1, iy), ux), lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), ux), uy);
  }

  // ---------- GLSL Shaders (4-pass coded-lilies pipeline) ----------
  const windGLSL = `
    vec3 windOffset(vec3 p, float t, float windAmt) {
      float h = clamp((p.y + 2.02) / 3.35, 0.0, 1.4);
      float bend = h * h;
      float gust = 0.68 + 0.32 * sin(t * 0.42 + p.x * 0.35);
      float phase = p.y * 0.52 + p.x * 0.40;
      float swayX = (sin(t * 1.15 - phase) * 0.17 + sin(t * 2.08 - phase * 1.4) * 0.048) * gust;
      float swayZ = (cos(t * 0.90 - phase * 0.8) * 0.105 + sin(t * 1.72 + p.x * 0.7) * 0.032) * gust;
      float swayY = -abs(swayX) * 0.10 + sin(t * 1.45 - p.x * 0.9) * 0.022 * h;
      return vec3(swayX * bend, swayY * h, swayZ * bend) * windAmt;
    }
  `;

  const pointVS = `
    attribute vec3 aPos; attribute vec3 aCol; attribute float aSize; attribute float aAlpha; attribute float aPhase;
    uniform mat4 uMVP; uniform float uTime; uniform float uScale; uniform float uWind; uniform float uRise;
    varying vec3 vCol; varying float vAlpha;
    ${windGLSL}
    void main() {
      vec3 p = aPos;
      if (uRise > 0.5 && aPhase > 1.5) {
        // Rising mist/ember mode (encoded by aPhase > 1.5)
        float cyc = fract((aPhase - 1.5) + uTime * 0.085);
        p.y = mix(-1.4, 2.1, cyc);
        p.x += sin(uTime * 0.9 + aPhase * 8.0) * 0.16;
        p.z += cos(uTime * 0.7 + aPhase * 6.0) * 0.10;
        vAlpha = aAlpha * sin(cyc * 3.14159);
      } else {
        p += windOffset(aPos, uTime, uWind);
        float fl = clamp((aPos.y + 1.8) / 3.0, 0.0, 1.0) * uWind;
        p.x += sin(uTime * 2.5 + aPos.y * 2.8 + aPhase * 3.14) * 0.011 * fl;
        p.z += sin(uTime * 2.0 + aPos.x * 2.2 - aPos.y * 1.6) * 0.011 * fl;
        vAlpha = aAlpha;
      }
      float tw = sin(uTime * 1.4 + aPhase * 6.28318);
      vec4 clip = uMVP * vec4(p, 1.0);
      gl_Position = clip;
      gl_PointSize = clamp(aSize * uScale * clamp(5.4 / max(clip.w, 0.5), 0.45, 2.2), 1.2, 54.0);
      vCol = aCol * (0.94 + 0.08 * tw);
    }
  `;

  const pointFS = `
    precision mediump float; varying vec3 vCol; varying float vAlpha;
    void main() {
      vec2 c = gl_PointCoord - vec2(0.5);
      float r2 = dot(c, c);
      if (r2 > 0.25) discard;
      gl_FragColor = vec4(vCol, vAlpha * smoothstep(0.25, 0.11, r2));
    }
  `;
  const glowFS = `
    precision mediump float; varying vec3 vCol; varying float vAlpha;
    void main() {
      vec2 c = gl_PointCoord - vec2(0.5);
      float r2 = dot(c, c);
      if (r2 > 0.25) discard;
      float fall = exp(-r2 * 16.0);
      gl_FragColor = vec4(vCol * fall, vAlpha * fall);
    }
  `;
  const lineVS = `
    attribute vec3 aPos; attribute vec3 aCol; attribute float aAlpha; attribute float aPhase;
    uniform mat4 uMVP; uniform float uTime; uniform float uWind; uniform float uAlphaMul; uniform float uFlutter;
    varying vec3 vCol; varying float vAlpha;
    ${windGLSL}
    void main() {
      vec3 p = aPos + windOffset(aPos, uTime, uWind);
      float fl = clamp((aPos.y + 1.8) / 3.0, 0.0, 1.0) * uWind;
      p.x += sin(uTime * 2.5 + aPos.y * 2.8 + aPhase * 6.28) * uFlutter * fl;
      p.z += sin(uTime * 2.0 + aPos.x * 2.2 - aPos.y * 1.6 + aPhase * 3.1) * uFlutter * fl;
      gl_Position = uMVP * vec4(p, 1.0);
      vCol = aCol;
      vAlpha = aAlpha * uAlphaMul * (0.88 + 0.14 * sin(uTime * 1.4 + aPhase * 12.56));
    }
  `;
  const lineFS = `precision mediump float; varying vec3 vCol; varying float vAlpha; void main() { gl_FragColor = vec4(vCol, vAlpha); }`;

  function compile(type, src) {
    const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return sh;
  }
  function makeProg(vs, fs) {
    const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); return p;
  }
  const ptProg = makeProg(pointVS, pointFS);
  const glowProg = makeProg(pointVS, glowFS);
  const lineProg = makeProg(lineVS, lineFS);

  // ---------- Scene Builder Context ----------
  function newBuilder(sVal) {
    srand(sVal);
    const PTS = [], FUZZ = [], CONN = [], GLOW = [], surf = [];
    const putPt = (x, y, z, col, size, alpha = 1.0, phase = rand()) => PTS.push(x, y, z, col[0], col[1], col[2], size, alpha, phase);
    const putGlow = (x, y, z, col, size, alpha, phase = rand()) => GLOW.push(x, y, z, col[0], col[1], col[2], size, alpha, phase);
    const putLine = (arr, a, b, colA, colB, alA, alB, ph = rand()) => arr.push(a[0], a[1], a[2], colA[0], colA[1], colA[2], alA, ph, b[0], b[1], b[2], colB[0], colB[1], colB[2], alB, ph);
    const sample = (x, y, z) => surf.push([x, y, z]);

    function buildWeb(targetLines, maxDist, minDx, alphaMax) {
      const bins = new Map(), bh = 0.025;
      for (let i = 0; i < surf.length; i++) {
        const k = Math.floor(surf[i][1] / bh);
        let arr = bins.get(k); if (!arr) { arr = []; bins.set(k, arr); }
        arr.push(i);
      }
      let made = 0, guard = 0;
      const rowCnt = new Map();
      while (made < targetLines && guard++ < targetLines * 11 && surf.length > 4) {
        const a = surf[(rand() * surf.length) | 0];
        const bk = Math.floor(a[1] / bh);
        if ((rowCnt.get(bk) || 0) > 220) continue;
        const row = bins.get(bk + (rand() < 0.2 ? (rand() < 0.5 ? -1 : 1) : 0));
        if (!row || row.length < 2) continue;
        const b = surf[row[(rand() * row.length) | 0]];
        const dx = Math.abs(a[0] - b[0]), d = Math.hypot(dx, a[1] - b[1], a[2] - b[2]);
        if (dx < minDx || d > maxDist) continue;
        const g = rnd(0.75, 0.96) * lerp(1.0, 0.6, d / maxDist);
        const al = rnd(alphaMax * 0.35, alphaMax) * lerp(1.05, 0.5, d / maxDist);
        putLine(CONN, [a[0], a[1], a[2] - 0.04], [b[0], b[1], b[2] - 0.04], [g, g * 0.96, g * 0.96], [g, g * 0.96, g * 0.96], al, al);
        rowCnt.set(bk, (rowCnt.get(bk) || 0) + 1);
        made++;
      }
    }

    function addStem(headPos, backPos, rootPos, radius, rootOff, cDark, cMid, cHi, steps = 2600, fuzzCol = [0.7, 0.9, 0.5]) {
      const endPos = addV(rootPos, rootOff || [0, 0, 0]);
      const c1 = addV(backPos, [rnd(-0.03, 0.03), -0.14, -0.05]);
      const c2 = [lerp(backPos[0], endPos[0], 0.52) + rnd(-0.03, 0.03), lerp(backPos[1], endPos[1], 0.58), lerp(backPos[2], endPos[2], 0.5) - 0.04];
      for (let i = 0; i < steps; i++) {
        const t = i / steps, p = bezier3(headPos, c1, c2, endPos, t), pN = bezier3(headPos, c1, c2, endPos, Math.min(1, t + 0.01));
        const tang = normV(subV(pN, p)), b = makeBasis(tang, [0, 0, 1]), ang = rand() * Math.PI * 2, r = radius * lerp(0.84, 1.12, t);
        const radial = addV(sclV(b.right, Math.cos(ang)), sclV(b.up, Math.sin(ang)));
        const x = p[0] + radial[0] * r, y = p[1] + radial[1] * r, z = p[2] + radial[2] * r;
        const lt = 0.5 + 0.5 * dotV(radial, normV([-0.3, 0.45, 0.85]));
        let col = mix3(cDark, cMid, clamp(lt * 0.9, 0, 1));
        col = mix3(col, cHi, smoothstep(0.62, 1, lt) * 0.65);
        const j = rnd(0.86, 1.12);
        putPt(x, y, z, [col[0] * j, col[1] * j, col[2] * j], rnd(3.2, 4.9), 0.98);
        if (i % 28 === 0 && t > 0.1 && t < 0.9) sample(x, y, z);
        if (rand() < 0.035) {
          const hl = rnd(0.016, 0.045), hd = normV(addV(radial, sclV(tang, rnd(-0.2, 0.25))));
          putLine(FUZZ, [x, y, z], [x + hd[0] * hl, y + hd[1] * hl, z + hd[2] * hl], fuzzCol, [0.85, 0.94, 0.78], 0.22, 0.0);
        }
      }
    }

    function addLeaf(origin, dir, len, maxW, arch, count = 3000) {
      const b = makeBasis(dir, [0, 0, 1]), av = normV(addV(sclV(b.up, 0.3), [0, -0.55, 0.45])), po = rnd(0, 6.28);
      for (let i = 0; i < count; i++) {
        const u = Math.pow(rand(), 0.92); let v = rnd(-1, 1); if (rand() < 0.22) v = Math.sign(v) * Math.pow(Math.abs(v), 0.5);
        const wEnv = Math.sin(Math.pow(u, 0.76) * Math.PI) * (1 - 0.14 * u), w = maxW * wEnv;
        let p = addV(origin, sclV(b.fwd, u * len));
        p = addV(p, sclV(av, -Math.pow(u, 1.85) * arch * len));
        p = addV(p, sclV(b.right, v * w * 0.5));
        p = addV(p, sclV(b.up, Math.abs(v) * w * 0.22 * (1 - 0.3 * u)));
        const mid = Math.exp(-v * v * 85) * (1 - u * 0.32);
        let col = mix3([0.13, 0.38, 0.09], [0.28, 0.62, 0.16], 1 - Math.abs(v) * 0.55);
        col = mix3(col, [0.64, 0.88, 0.28], clamp(mid * 0.88, 0, 1));
        col = mix3(col, [0.80, 0.94, 0.66], smoothstep(0.84, 1, Math.abs(v)) * 0.42);
        putPt(p[0], p[1], p[2], col, rnd(3.2, 5.0), 0.98);
        if (i % 32 === 0 && u > 0.12 && u < 0.9) sample(p[0], p[1], p[2]);
      }
    }

    function finalize(cfg) {
      const mk = (a) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); return b; };
      return {
        ptsBuf: mk(PTS), ptsCnt: PTS.length / 9,
        glowBuf: mk(GLOW), glowCnt: GLOW.length / 9,
        fuzzBuf: mk(FUZZ), fuzzCnt: FUZZ.length / 8,
        connBuf: mk(CONN), connCnt: CONN.length / 8,
        dist: cfg.dist || 5.1, target: cfg.target || [0, -0.05, 0],
        wind: cfg.wind !== undefined ? cfg.wind : 1.0,
        rise: cfg.rise ? 1.0 : 0.0,
        fuzzAlpha: cfg.fuzzAlpha || 1.12,
        dur: cfg.dur || 10.5
      };
    }

    return { PTS, FUZZ, CONN, GLOW, putPt, putGlow, putLine, sample, buildWeb, addStem, addLeaf, finalize };
  }

  // ---------- 1. STARGAZER (direct faithful port of C:\Users\Pranay\coded-lilies\script.js!) ----------
  function buildStargazer() {
    const B = newBuilder(0x5f3759df);
    const keyLight = normV([-0.32, 0.48, 0.82]);

    function addBud(center, axis, length) {
      const b = makeBasis(axis, [0, 0, 1]);
      for (let i = 0; i < 9500; i++) {
        const u = rand(), prof = Math.pow(Math.sin(Math.pow(u, 0.78) * Math.PI), 0.72) * lerp(0.5, 1, smoothstep(0, 0.22, u)) * (1 - 0.16 * smoothstep(0.75, 1, u));
        const ang = rand() * 6.283, r = 0.158 * prof * (0.86 + 0.12 * (0.5 + 0.5 * Math.cos(ang * 3 + 0.4)) + 0.05 * (0.5 + 0.5 * Math.cos(ang * 6 + 0.4)));
        const radial = addV(sclV(b.right, Math.cos(ang)), sclV(b.up, Math.sin(ang)));
        const p = addV(addV(center, sclV(b.fwd, (u - 0.36) * length)), addV(sclV(radial, r), sclV(b.right, Math.sin(u * Math.PI) * 0.022)));
        const lt = 0.5 + 0.5 * dotV(radial, normV([-0.25, 0.35, 0.85]));
        let col = mix3([0.20, 0.41, 0.08], [0.56, 0.76, 0.19], clamp(lt * 0.72 + 0.28, 0, 1));
        col = mix3(col, [0.90, 0.96, 0.66], smoothstep(0.72, 1, u) * 0.55);
        B.putPt(p[0], p[1], p[2], col, rnd(3.2, 5.0), 0.99);
        if (i % 12 === 0) B.sample(p[0], p[1], p[2]);
        if (rand() < 0.08 || (u > 0.84 && rand() < 0.18)) {
          const hl = rnd(0.028, 0.082), hd = normV(addV(radial, sclV(b.fwd, rnd(-0.15, 0.38))));
          B.putLine(B.FUZZ, p, addV(p, sclV(hd, hl)), [0.80, 0.91, 0.60], [0.95, 0.99, 0.88], 0.34, 0.0);
        }
      }
    }

    function addLily(center, axis, scale, opts = {}) {
      const wilt = !!opts.wilt, totalPts = opts.n || 32000, roll = opts.roll || 0;
      const b0 = makeBasis(axis, opts.upHint || [0, 1, 0]), cr = Math.cos(roll), sr = Math.sin(roll);
      const basis = { right: addV(sclV(b0.right, cr), sclV(b0.up, sr)), up: addV(sclV(b0.right, -sr), sclV(b0.up, cr)), fwd: b0.fwd };
      const pPts = Math.floor(totalPts * (wilt ? 0.97 : 0.86) / 6);

      for (let pi = 0; pi < 6; pi++) {
        const isIn = pi % 2 === 0, ang = opts.angles ? opts.angles[pi] : (pi / 6) * 6.283;
        const pLen = (opts.lengths ? opts.lengths[pi] : isIn ? 1.02 : 0.96) * scale * (wilt ? 0.74 : 1);
        const pMaxW = (opts.widths ? opts.widths[pi] : isIn ? 0.52 : 0.44) * scale * (wilt ? 0.78 : 1);
        const pCurl = (opts.curls ? opts.curls[pi] : isIn ? 0.58 : 0.66) * (wilt ? -0.35 : 1);
        const pFlare = (opts.flares ? opts.flares[pi] : isIn ? 1.02 : 1.06) * (wilt ? 0.52 : 1);
        const pPh = pi * 2.13 + (opts.phaseSeed || 0), backS = isIn ? 0.015 * scale : -0.04 * scale;
        const rBase = normV(addV(sclV(basis.right, Math.cos(ang)), sclV(basis.up, Math.sin(ang))));
        const tBase = normV(crossV(basis.fwd, rBase));

        const evalP = (u, v) => {
          const rawW = Math.pow(Math.max(0, Math.sin(Math.pow(u, 0.78) * Math.PI)), 0.72) * (1 - 0.36 * Math.pow(u, 2.2)) * lerp(0.16, 1, smoothstep(0, 0.24, u));
          const w = pMaxW * rawW;
          let rd, fd;
          if (wilt) {
            rd = pLen * (0.1 + Math.sin(Math.pow(u, 0.72) * Math.PI * 0.82) * 0.36 + Math.pow(Math.max(0, u - 0.52), 1.45) * 0.42) * pFlare * 1.56 + Math.sin(u * 12 + pPh) * 0.024 * scale * u;
            fd = pLen * (u * 0.9 + 0.05 * Math.sin(u * 7));
          } else {
            rd = pLen * Math.pow(u, 0.86) * pFlare;
            fd = Math.pow(u, 0.82) * pLen * 0.3 - Math.pow(Math.max(0, u - 0.32), 1.9) * pLen * pCurl * 0.95 + backS;
          }
          const av = Math.abs(v), cup = av * av * w * (wilt ? 0.085 : lerp(0.125, -0.04, smoothstep(0.28, 0.9, u))) * 2.6 - Math.exp(-v * v * 28) * (1 - u * 0.55) * 0.028 * scale;
          const ruf = Math.sin(u * (wilt ? 15 : 11.5) + pPh) * (wilt ? 0.042 : 0.032) * scale * Math.pow(av, 1.8) * rawW * 1.4;
          return { p: addV(addV(center, sclV(rBase, rd)), addV(sclV(basis.fwd, fd + cup + ruf), sclV(tBase, v * w * 0.5))), rawW };
        };

        const spots = [];
        if (!wilt) for (let s = 0; s < 34; s++) { const su = rnd(0.08, 0.64); spots.push([su, rnd(-0.52, 0.52), rnd(0.015, 0.032)]); }

        for (let i = 0; i < pPts; i++) {
          let u = rand(), v = rnd(-1, 1); const pk = rand();
          if (pk < 0.2) v = (rand() < 0.5 ? -1 : 1) * lerp(0.84, 1, Math.pow(rand(), 0.72));
          else if (pk < 0.31) { u = Math.pow(rand(), 1.35) * 0.54; v = rnd(-0.42, 0.42); }
          const { p, rawW } = evalP(u, v);
          let nrm = normV(crossV(subV(evalP(Math.min(1, u + 0.012), v).p, p), subV(evalP(u, clamp(v + 0.025, -1, 1)).p, p)));
          if (dotV(nrm, basis.fwd) < 0) nrm = sclV(nrm, -1);
          const sh3 = lerp(0.62, 1.18, clamp(0.5 + 0.5 * dotV(nrm, keyLight), 0, 1));
          const av = Math.abs(v), n1 = vnoise(u * 13 + pPh, v * 7.5), n2 = vnoise(u * 29 - pPh, v * 19);
          let col, sz = rnd(3.0, 5.0);

          if (wilt) {
            col = mix3([0.26, 0.29, 0.09], [0.60, 0.63, 0.23], clamp(0.32 + n1 * 0.46, 0, 1));
            col = mix3(col, [0.85, 0.84, 0.54], smoothstep(0.62, 1, av) * 0.72 + (1 - u) * 0.14);
            col = [col[0] * sh3, col[1] * sh3, col[2] * sh3];
            col = mix3(col, [0.97, 0.95, 0.86], smoothstep(0.82, 1, av) * 0.76);
            sz = rnd(2.8, 4.4);
          } else {
            const tm = 1 - smoothstep(0.06, lerp(0.48, 0.15, smoothstep(0, 0.68, av)), u);
            col = mix3([0.56, 0.03, 0.19], [0.92, 0.11, 0.42], clamp(0.36 + u * 0.3 + n1 * 0.34, 0, 1));
            col = mix3(col, [1.0, 0.36, 0.63], smoothstep(0.58, 0.87, av) * 0.65 + smoothstep(0.74, 1, u) * 0.28);
            col = [col[0] * sh3, col[1] * sh3, col[2] * sh3];
            col = mix3(col, mix3([0.66, 0.83, 0.17], [0.90, 0.93, 0.34], clamp(0.32 + n2 * 0.48, 0, 1)), clamp(tm * 0.94 + Math.exp(-v * v * 44) * (1 - smoothstep(0.3, 0.78, u)) * 0.46, 0, 1));
            for (let s = 0; s < spots.length; s++) {
              const sp = spots[s], d = Math.hypot((u - sp[0]) * 1.45, v - sp[1]);
              if (d < sp[2] * 1.25) { col = mix3(col, [0.10, 0.012, 0.04], (1 - smoothstep(sp[2] * 0.4, sp[2] * 1.2, d)) * 0.92); break; }
            }
            const em = clamp(smoothstep(lerp(0.86, 0.78, u), 0.985, av) + smoothstep(0.91, 1, u) * 0.62, 0, 1);
            col = mix3(col, [1.0, 0.93, 0.96], em * 0.9);
            if (em > 0.35) sz += 0.45;
          }
          B.putPt(p[0], p[1], p[2], col, sz, 0.985);
          if (i % (wilt ? 16 : 22) === 0 && (av > 0.7 || u > 0.72)) B.sample(p[0], p[1], p[2]);
          if ((av > (wilt ? 0.78 : 0.85) || u > 0.92) && rand() < (wilt ? 0.46 : 0.35)) {
            const hd = normV(addV(sclV(tBase, Math.sign(v || 1)), addV(sclV(rBase, u > 0.9 ? 0.68 : rnd(-0.2, 0.38)), sclV(basis.fwd, rnd(-0.34, 0.34)))));
            const hl = (wilt ? rnd(0.042, 0.125) : rnd(0.036, 0.115)) * scale * (0.55 + 0.55 * Math.min(1, rawW + 0.2));
            B.putLine(B.FUZZ, p, addV(p, sclV(hd, hl)), wilt ? [0.92, 0.90, 0.72] : [1, 0.9, 0.95], [1, 0.98, 0.99], rnd(0.28, 0.52), 0.0);
          }
        }
      }

      if (!wilt) {
        const dd = opts.stamenDroop ? normV(opts.stamenDroop) : normV(addV(basis.fwd, [0, -0.4, 0.2]));
        for (let si = 0; si < 6; si++) {
          const sa = (si / 6) * 6.283 + 0.25 + rnd(-0.14, 0.14), sr2 = addV(sclV(basis.right, Math.cos(sa)), sclV(basis.up, Math.sin(sa))), sl = 0.72 * scale * rnd(0.86, 1.12);
          const p0 = addV(center, sclV(basis.fwd, 0.04 * scale));
          const p1 = addV(p0, addV(sclV(basis.fwd, sl * 0.35), addV(sclV(dd, sl * 0.22), sclV(sr2, sl * 0.1))));
          const p2 = addV(p0, addV(sclV(basis.fwd, sl * 0.62), addV(sclV(dd, sl * 0.5), sclV(sr2, sl * 0.24))));
          const p3 = addV(p0, addV(sclV(basis.fwd, sl * 0.72), addV(sclV(dd, sl * 0.68), sclV(sr2, sl * 0.34))));
          for (let i = 0; i < 160; i++) { const t = i / 160, p = bezier3(p0, p1, p2, p3, t); B.putPt(p[0], p[1], p[2], mix3([0.62, 0.80, 0.18], [0.92, 0.90, 0.40], t * 0.78), rnd(3.2, 4.4), 0.99); }
          const aa = normV(addV(sclV(sr2, 0.5), [rnd(-0.5, 0.5), rnd(-0.5, 0.5), 0])), ao = normV(crossV(aa, basis.fwd));
          for (let i = 0; i < 220; i++) {
            const t = rnd(-1, 1), prof = Math.sqrt(Math.max(0.08, 1 - t * t)), a = rand() * 6.283, r = 0.024 * scale * prof;
            const ap = addV(p3, addV(sclV(aa, t * 0.082 * scale), addV(sclV(ao, Math.cos(a) * r), sclV(basis.fwd, Math.sin(a) * r))));
            B.putPt(ap[0], ap[1], ap[2], mix3([0.78, 0.28, 0.02], [1.0, 0.68, 0.09], rand()), rnd(2.8, 4.4), 1.0);
            if (i % 44 === 0) B.putGlow(ap[0], ap[1], ap[2], [1, 0.52, 0.08], rnd(14, 24), 0.12);
          }
        }
        B.putGlow(center[0], center[1], center[2], [0.88, 0.94, 0.32], 52 * scale, 0.12);
      }
    }

    const root = [-0.02, -2.02, -0.24];
    const F = [
      { c: [-0.54, 0.82, 0.06], a: [-0.46, 0.10, 0.88], l: 0.90, roll: 0.38, angles: [0.36, 1.38, 2.40, 3.44, 4.48, 5.48], lengths: [1.02, 1.00, 1.02, 1.08, 0.94, 0.96], widths: [0.54, 0.44, 0.54, 0.45, 0.50, 0.43], curls: [0.6, 0.58, 0.52, 0.62, 0.55, 0.54], flares: [1.04, 1.04, 1.02, 1.08, 1, 1.02], stamenDroop: [-0.94, -0.26, 0.22], phaseSeed: 0.3, n: 32000 },
      { c: [0.58, 0.18, 0.26], a: [0.22, 0.04, 0.97], l: 0.96, roll: 0.18, angles: [0.24, 1.24, 2.18, 3.24, 4.24, 5.20], lengths: [0.98, 1.06, 1.02, 0.98, 0.94, 0.94], widths: [0.56, 0.46, 0.54, 0.44, 0.52, 0.44], curls: [0.62, 0.62, 0.52, 0.58, 0.6, 0.62], flares: [1.04, 1.06, 1.02, 1.04, 1, 1], stamenDroop: [0.56, -0.48, 0.40], phaseSeed: 1.7, n: 36000 },
      { c: [-0.52, -0.78, 0.16], a: [-0.22, -0.40, 0.89], l: 0.90, roll: 0.06, angles: [0.06, 1.48, 2.74, 3.55, 4.62, 5.56], lengths: [1.14, 0.90, 1.12, 0.90, 0.88, 0.92], widths: [0.46, 0.44, 0.48, 0.42, 0.48, 0.42], curls: [0.62, 0.55, 0.64, 0.52, 0.56, 0.58], flares: [1.10, 0.98, 1.08, 0.96, 1, 1], stamenDroop: [-0.08, -0.94, 0.34], phaseSeed: 3.1, n: 30000 }
    ];
    const wlt = { c: [0.76, -0.58, -0.02], a: [0.14, -0.98, 0.14], l: 0.90, wilt: true, phaseSeed: 4.5, n: 16000 };
    const bud = { c: [0.22, 1.24, -0.20], a: [0.18, 0.96, 0.16], l: 0.86 };

    [...F, wlt, bud].forEach((f, hi) => B.addStem(f.c, addV(f.c, sclV(normV(f.a), f === wlt ? -0.2 : -0.42)), root, f === bud ? 0.024 : 0.027, [[ -0.08, 0, 0.02 ], [ 0.06, 0, 0.01 ], [ -0.04, 0, 0.04 ], [ 0.1, 0, -0.02 ], [ 0.01, 0, -0.04 ]][hi], [0.09, 0.25, 0.05], [0.22, 0.52, 0.12], [0.54, 0.80, 0.24]));
    B.addLeaf([0.04, -1.28, -0.34], [-0.14, 0.92, 0.20], 0.82, 0.15, 0.28);
    B.addLeaf([-0.08, -1.42, -0.28], [-0.36, 0.78, 0.24], 0.76, 0.14, 0.30);
    B.addLeaf([0.08, -1.36, -0.24], [0.34, 0.76, 0.20], 0.72, 0.14, 0.28);
    B.addLeaf([0.00, -1.56, -0.18], [0.06, 0.94, 0.12], 0.68, 0.15, 0.24);
    addBud(bud.c, bud.a, bud.l);
    addLily(wlt.c, wlt.a, wlt.l, wlt);
    F.forEach((f) => addLily(f.c, f.a, f.l, f));
    B.buildWeb(14000, 1.38, 0.24, 0.042);
    return B.finalize({ dist: 4.55, target: [-0.02, -0.05, 0], fuzzAlpha: 1.15, dur: 11.0 });
  }

  // ---------- 2. SILK PEONIES (diamondart.dev — 3 ultra-lush fibrous 6-tier peonies + swirling wisps) ----------
  function buildSilk() {
    const B = newBuilder(0x314159);
    const root = [-0.04, -1.85, -0.18];

    function addPeony(center, axis, rad, layers, pSeed) {
      const b = makeBasis(axis, [0, 1, 0]);
      for (let l = 0; l < layers; l++) {
        const lf = l / (layers - 1), count = 6 + Math.floor(lf * 7), rL = rad * (0.28 + lf * 0.76);
        for (let pi = 0; pi < count; pi++) {
          const ang = (pi / count) * 6.283 + l * 0.61 + rnd(-0.14, 0.14);
          const rb = normV(addV(sclV(b.right, Math.cos(ang)), sclV(b.up, Math.sin(ang))));
          const tb = normV(crossV(b.fwd, rb));
          const span = (0.48 + (1 - lf) * 0.14) * (6.283 / count) * 1.48;
          const nFib = 16, segs = 58;
          for (let fi = 0; fi < nFib; fi++) {
            const ff = fi / (nFib - 1);
            const col = ff < 0.42 ? mix3([0.46, 0.08, 0.22], [0.90, 0.36, 0.54], ff / 0.42)
              : ff < 0.80 ? mix3([0.90, 0.36, 0.54], [0.97, 0.70, 0.64], (ff - 0.42) / 0.38)
              : mix3([0.97, 0.70, 0.64], [1.0, 0.95, 0.92], (ff - 0.8) / 0.2);
            let prev = null;
            for (let s = 0; s <= segs; s++) {
              const su = s / segs, aLocal = (su - 0.5) * span * (0.55 + 0.45 * Math.sin(ff * Math.PI * 0.75));
              const ruf = Math.sin(su * 14 + pSeed + l * 1.7 + pi) * (0.03 + ff * 0.06) * rL;
              const r = rL * (0.22 + ff * 0.8) + ruf;
              const lift = (1 - lf) * 0.32 * rad + Math.sin(ff * Math.PI * 0.85) * 0.18 * rad * (1 - lf * 0.5);
              let p = addV(center, sclV(rb, Math.cos(aLocal) * r));
              p = addV(p, sclV(tb, Math.sin(aLocal) * r));
              p = addV(p, sclV(b.fwd, lift));
              // Dense velvety silk body + striated line ridges
              B.putPt(p[0], p[1], p[2], col, ff > 0.88 ? 4.1 : rnd(2.8, 3.8), 0.96);
              if (s % 2 === 0 && prev && ff > 0.25) {
                B.putLine(B.FUZZ, prev, p, col, col, ff > 0.86 ? 0.55 : 0.22, ff > 0.86 ? 0.55 : 0.22);
              }
              if (s % 16 === 0 && ff > 0.75) B.sample(p[0], p[1], p[2]);
              prev = p;
            }
          }
        }
      }
      // Swirling ethereal glowing strands haloing each peony
      for (let i = 0; i < 48; i++) {
        let a0 = rand() * 6.283, r0 = rad * rnd(0.55, 1.35), sp = rnd(0.9, 1.9) * (rand() < 0.5 ? 1 : -1), prev = null;
        const cS = i % 3 === 0 ? [1.0, 0.91, 0.95] : [0.98, 0.74, 0.82];
        for (let k = 0; k <= 14; k++) {
          const u = k / 14, a = a0 + u * sp, r = r0 * (0.9 + Math.sin(u * 6.28) * 0.12);
          const p = addV(center, addV(sclV(b.right, Math.cos(a) * r), addV(sclV(b.up, Math.sin(a) * r), sclV(b.fwd, (u - 0.5) * 0.28))));
          if (prev) B.putLine(B.FUZZ, prev, p, cS, cS, 0.34 * Math.sin(u * Math.PI), 0.28 * Math.sin(u * Math.PI));
          prev = p;
        }
      }
      B.putGlow(center[0], center[1], center[2], [1.0, 0.72, 0.80], 85 * rad, 0.16);
    }

    const heads = [
      { c: [0.16, 0.86, -0.06], a: [0.16, 0.22, 0.96], r: 0.56, l: 5, s: 1.1 },
      { c: [-0.74, 0.22, 0.08], a: [-0.28, 0.14, 0.95], r: 0.62, l: 5, s: 2.7 },
      { c: [0.46, -0.34, 0.28], a: [0.12, -0.08, 0.99], r: 0.78, l: 6, s: 4.3 }
    ];
    heads.forEach((h, i) => {
      B.addStem(h.c, addV(h.c, [0, -0.35, -0.18]), root, 0.028, [(i - 1) * 0.07, 0, 0], [0.24, 0.07, 0.13], [0.46, 0.16, 0.24], [0.78, 0.42, 0.50], 2200, [0.85, 0.52, 0.64]);
      addPeony(h.c, h.a, h.r, h.l, h.s);
    });
    B.buildWeb(7500, 1.35, 0.28, 0.026);
    return B.finalize({ dist: 4.3, target: [-0.02, 0.04, 0], fuzzAlpha: 0.95, dur: 11.0 });
  }

  // ---------- 3. MIST LILIES (artinpython — cosine-veined stippled pink lilies + rising mist wisps) ----------
  function buildMist() {
    const B = newBuilder(0x80808);
    function addMistLily(center, axis, scale, density) {
      const b = makeBasis(axis, [0, 1, 0]);
      for (let pi = 0; pi < 6; pi++) {
        const ang = (pi / 6) * 6.283;
        const rb = normV(addV(sclV(b.right, Math.cos(ang)), sclV(b.up, Math.sin(ang))));
        const tb = normV(crossV(b.fwd, rb));
        for (let i = 0; i < density; i++) {
          const s = Math.pow(rand(), 0.76), v = rnd(-1, 1), a = Math.abs(v);
          const w = Math.sin(Math.pow(s, 0.72) * Math.PI) * 0.36 * scale;
          const rDist = s * 0.98 * scale, fDist = Math.pow(s, 0.8) * 0.28 * scale - Math.pow(s, 1.9) * 0.36 * scale + a * a * 0.05 * scale;
          const p = addV(center, addV(sclV(rb, rDist), addV(sclV(tb, v * w), sclV(b.fwd, fDist))));
          const throat = smoothstep(0.39, 0.04, s);
          const rim = Math.max(smoothstep(0.90, 1.0, a), smoothstep(0.94, 1.0, s));
          const midrib = smoothstep(0.11, 0.0, a) * smoothstep(0.92, 0.2, s);
          const vein = Math.pow(0.5 + 0.5 * Math.cos(Math.PI * 9 * v + 2.5 * s * Math.sign(v)), 11) * smoothstep(0, 0.3, s) * smoothstep(0.98, 0.7, s);
          let col = mix3([0.70, 0.08, 0.38], [0.96, 0.30, 0.60], smoothstep(0.18, 0.9, s));
          col = mix3(col, [1.0, 0.78, 0.90], Math.max(0.55 * midrib, 0.6 * vein));
          col = mix3(col, [0.94, 0.96, 0.56], throat * 0.85);
          col = mix3(col, [1.0, 0.95, 0.98], rim * 0.94);
          B.putPt(p[0], p[1], p[2], col, rim > 0.5 ? 4.4 : 3.2, 0.98);
          if (i % 18 === 0 && (a > 0.82 || s > 0.85)) B.sample(p[0], p[1], p[2]);
          if (rim > 0.7 && rand() < 0.28) {
            const hd = normV(addV(tb, sclV(rb, 0.3)));
            B.putLine(B.FUZZ, p, addV(p, sclV(hd, rnd(0.03, 0.08) * scale)), [1, 0.88, 0.94], [1, 0.98, 1], 0.36, 0);
          }
        }
      }
      for (let si = 0; si < 6; si++) {
        const sa = (si / 6) * 6.283 + 0.3;
        for (let i = 0; i < 120; i++) {
          const u = i / 119, r = (0.04 + u * 0.24) * scale, f = (u * 0.44 - u * u * 0.1) * scale;
          const p = addV(center, addV(sclV(b.right, Math.cos(sa) * r), addV(sclV(b.up, Math.sin(sa) * r), sclV(b.fwd, f))));
          B.putPt(p[0], p[1], p[2], u > 0.88 ? [1, 0.96, 0.76] : mix3([0.74, 0.94, 0.42], [1, 0.9, 0.56], u), u > 0.88 ? 4.8 : 3.0, 1.0);
        }
      }
      B.putGlow(center[0], center[1], center[2], [1.0, 0.52, 0.76], 62 * scale, 0.14);
    }

    function addBud(center, tilt) {
      const b = makeBasis([Math.sin(tilt), Math.cos(tilt), 0.15], [0, 0, 1]);
      for (let i = 0; i < 4500; i++) {
        const u = rand(), a = rand() * 6.283, r = Math.sin(Math.pow(u, 0.72) * Math.PI) * 0.18;
        const p = addV(center, addV(sclV(b.fwd, u * 0.72), addV(sclV(b.right, Math.cos(a) * r), sclV(b.up, Math.sin(a) * r))));
        B.putPt(p[0], p[1], p[2], u < 0.28 ? mix3([0.46, 0.72, 0.34], [0.94, 0.46, 0.66], u / 0.28) : mix3([0.88, 0.22, 0.50], [1, 0.86, 0.92], (u - 0.28) / 0.72), rnd(3.2, 4.6), 0.98);
      }
    }

    const root = [0, -1.9, -0.1];
    B.addStem([0.04, 0.18, 0.24], [0.02, -0.25, 0.05], root, 0.028, [0, 0, 0], [0.18, 0.50, 0.22], [0.36, 0.72, 0.34], [0.64, 0.88, 0.46]);
    B.addStem([-0.82, 0.56, -0.02], [-0.55, 0.1, -0.1], root, 0.024, [-0.06, 0, 0], [0.18, 0.50, 0.22], [0.36, 0.72, 0.34], [0.64, 0.88, 0.46]);
    B.addStem([-0.74, -0.44, 0.16], [-0.5, -0.8, 0], root, 0.024, [-0.04, 0, 0.04], [0.18, 0.50, 0.22], [0.36, 0.72, 0.34], [0.64, 0.88, 0.46]);
    B.addStem([0.78, -0.44, 0.12], [0.55, -0.9, 0], root, 0.022, [0.06, 0, 0], [0.18, 0.50, 0.22], [0.36, 0.72, 0.34], [0.64, 0.88, 0.46]);
    B.addLeaf([0.02, -1.35, -0.15], [-0.32, 0.85, 0.2], 0.82, 0.15, 0.28);
    B.addLeaf([0.08, -1.42, -0.15], [0.35, 0.82, 0.18], 0.78, 0.14, 0.28);

    addMistLily([0.04, 0.18, 0.24], [0.04, 0.14, 0.98], 0.98, 4200);
    addMistLily([-0.82, 0.56, -0.02], [-0.36, 0.24, 0.90], 0.64, 2400);
    addMistLily([-0.74, -0.44, 0.16], [-0.32, -0.18, 0.93], 0.58, 2200);
    addBud([0.78, -0.44, 0.12], 0.28);
    addBud([0.46, 0.54, -0.28], 0.14);

    // Rising pink/magenta ethereal mist particles (aPhase > 1.5 triggers rising GLSL mode!)
    for (let i = 0; i < 160; i++) {
      B.putGlow(rnd(-1.6, 1.6), 0, rnd(-0.8, 0.6), i % 2 === 0 ? [1.0, 0.42, 0.72] : [1.0, 0.76, 0.88], rnd(48, 118), rnd(0.055, 0.115), 1.5 + rand());
    }
    B.buildWeb(6500, 1.4, 0.25, 0.028);
    return B.finalize({ dist: 4.55, target: [0, 0, 0], rise: true, fuzzAlpha: 0.95, dur: 11.0 });
  }

  // ---------- 4. GOLDEN WATER LOTUS (translucent ivory/gold petals + electric blue tendrils + 3D rippled water!) ----------
  function buildLotus() {
    const B = newBuilder(0x99441);
    const center = [0.08, 0.18, 0.10], waterY = -0.78;
    const layers = [
      { n: 12, r: 1.05, tilt: 0.18, w: 0.48, g: 0.22 },
      { n: 10, r: 0.86, tilt: 0.42, w: 0.44, g: 0.45 },
      { n: 9,  r: 0.66, tilt: 0.68, w: 0.38, g: 0.72 },
      { n: 7,  r: 0.44, tilt: 0.98, w: 0.34, g: 0.96 }
    ];
    const b0 = makeBasis([0.16, 0.72, 0.68], [0, 1, 0]);
    layers.forEach((L, li) => {
      for (let pi = 0; pi < L.n; pi++) {
        const ang = (pi / L.n) * 6.283 + li * 0.42 + rnd(-0.12, 0.12);
        const rb = normV(addV(sclV(b0.right, Math.cos(ang)), sclV(b0.up, Math.sin(ang))));
        const tb = normV(crossV(b0.fwd, rb));
        for (let i = 0; i < 1650; i++) {
          const u = Math.pow(rand(), 0.78), v = rnd(-1, 1), av = Math.abs(v);
          const env = Math.sin(Math.pow(u, 0.7) * Math.PI), w = L.w * env * L.r;
          const rD = Math.pow(u, 0.88) * L.r * Math.cos(L.tilt * 0.75);
          const fD = Math.pow(u, 1.1) * L.r * Math.sin(L.tilt) * 0.65 + av * av * w * 0.34;
          const p = addV(center, addV(sclV(rb, rD), addV(sclV(tb, v * w * 0.5), sclV(b0.fwd, fD))));
          const vein = Math.pow(0.5 + 0.5 * Math.cos(v * 18), 4) * 0.25;
          let col = mix3([1.0, 0.82, 0.42], [0.98, 0.94, 0.88], smoothstep(0.1, 0.85, u));
          col = mix3(col, [0.58, 0.44, 0.32], (1 - L.g) * av * 0.35 * (1 - smoothstep(0.84, 1, av)));
          col = mix3(col, [1.0, 0.96, 0.82], clamp(vein + smoothstep(0.86, 1, av) * 0.75, 0, 1));
          B.putPt(p[0], p[1], p[2], col, rnd(2.8, 4.4), 0.72 + L.g * 0.22);
          if (av > 0.90 && rand() < 0.24) {
            const hd = normV(addV(tb, sclV(rb, 0.2)));
            B.putLine(B.FUZZ, p, addV(p, sclV(hd, rnd(0.02, 0.06))), [1.0, 0.94, 0.78], [1, 1, 1], 0.32, 0);
          }
        }
      }
    });
    B.putGlow(center[0], center[1] + 0.05, center[2] + 0.08, [1.0, 0.88, 0.52], 145, 0.28);

    // Electric-blue / cyan root-like energy tendrils flaring downward onto rippled water
    for (let i = 0; i < 38; i++) {
      const sp = -0.78 + (i / 37) * 1.56 + rnd(-0.06, 0.06), len = rnd(0.6, 0.85);
      let prev = [center[0] - 0.14, center[1] - 0.22, center[2]];
      for (let s = 1; s <= 18; s++) {
        const u = s / 18;
        const p = [center[0] - 0.14 + sp * Math.pow(u, 0.85) + Math.sin(u * 7 + i) * 0.05, Math.max(waterY, center[1] - 0.22 - u * len), center[2] + Math.cos(u * 5 + i) * 0.08];
        const col = i % 2 === 0 ? [0.24, 0.88, 1.0] : [0.22, 0.56, 1.0];
        B.putLine(B.FUZZ, prev, p, col, col, 0.65 * (1 - u * 0.4), 0.55 * (1 - u * 0.4));
        if (s % 4 === 0) B.putGlow(p[0], p[1], p[2], col, 28, 0.12);
        prev = p;
      }
    }

    // 3D rippled dark water surface plane with blue left & warm golden-amber right reflections!
    for (let i = 0; i < 16000; i++) {
      const x = rnd(-2.6, 2.6), z = rnd(-2.0, 1.6);
      const rip = Math.sin(z * 16 + Math.sin(x * 3)) * 0.018;
      const dBlue = Math.hypot(x + 0.35, z - 0.1);
      const dGold = Math.hypot(x - 0.72, z - 0.05);
      const wBlue = Math.exp(-dBlue * dBlue * 1.8);
      const wGold = Math.exp(-dGold * dGold * 1.4);
      const band = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(z * 26 + x * 2), 2.5);
      let col = [0.04, 0.07, 0.12];
      col = mix3(col, [0.20, 0.82, 1.0], wBlue * band * 0.88);
      col = mix3(col, [1.0, 0.72, 0.36], wGold * band * 0.78);
      B.putPt(x, waterY + rip, z, col, rnd(2.8, 4.8), clamp(0.32 + (wBlue + wGold) * 0.6, 0, 0.96));
    }
    B.putGlow(-0.28, waterY + 0.06, 0.12, [0.28, 0.84, 1.0], 140, 0.22);
    B.putGlow(0.68, waterY + 0.06, 0.08, [1.0, 0.72, 0.34], 150, 0.18);

    // Rising golden embers
    for (let i = 0; i < 90; i++) B.putGlow(rnd(-1.6, 1.6), 0, rnd(-0.6, 0.6), [1.0, 0.68, 0.26], rnd(10, 22), rnd(0.35, 0.8), 1.5 + rand());
    return B.finalize({ dist: 4.5, target: [0.06, -0.1, 0], wind: 0.22, rise: true, fuzzAlpha: 1.05, dur: 11.0 });
  }

  // ---------- 5. LYCORIS RADIATA FIELD (upgraded to 4-pass velvet/glow WebGL!) ----------
  function buildLycoris() {
    const B = newBuilder(0x4242);
    function addSpider(cx, cy, cz, sc, hero) {
      const top = [cx, cy, cz], bot = [cx, -1.85, cz];
      B.addStem(top, [cx + 0.08 * sc, cy - 0.15, cz], bot, 0.024 * sc, [0, 0, 0], [0.16, 0.36, 0.09], [0.30, 0.58, 0.16], [0.56, 0.82, 0.24], hero ? 2600 : 800);
      const fl = hero ? 7 : 5, pe = hero ? 6 : 5;
      for (let f = 0; f < fl; f++) {
        const fa = (f / fl) * 6.283;
        for (let p = 0; p < pe; p++) {
          const pa = fa + (p / pe - 0.5) * 1.45;
          for (let i = 0; i < (hero ? 160 : 58); i++) {
            const u = i / ((hero ? 160 : 58) - 1);
            const r = Math.sin(u * Math.PI * 0.92) * 0.56 * sc - (u > 0.65 ? (u - 0.65) * 0.2 * sc : 0);
            const y = (Math.sin(u * Math.PI * 1.15) * 0.28 - Math.pow(u, 1.9) * 0.44) * sc;
            const wv = Math.sin(u * 20 + p * 1.7 + f) * 0.042 * sc + rnd(-0.025, 0.025) * sc;
            const core = Math.pow(1 - Math.min(1, u * 2.1), 1.8);
            B.putPt(cx + Math.cos(pa) * r - Math.sin(pa) * wv, cy + y, cz + Math.sin(pa) * r + Math.cos(pa) * wv, [0.98, 0.08 + core * 0.72, 0.08 + core * 0.12], hero ? 3.4 : 2.6, 0.98);
          }
        }
      }
      B.putGlow(cx, cy + 0.06 * sc, cz, [1.0, 0.62, 0.18], hero ? 78 : 42, 0.22);
      const stN = hero ? 26 : 11;
      for (let s = 0; s < stN; s++) {
        const a = (s / stN) * 6.283 + rnd(-0.2, 0.2), len = (hero ? 1.38 : 0.92) * sc * rnd(0.8, 1.18), rm = (hero ? 0.94 : 0.62) * sc * rnd(0.7, 1.15);
        let prev = [cx, cy + 0.06 * sc, cz];
        for (let i = 1; i <= 26; i++) {
          const u = i / 26, r = Math.pow(u, 0.75) * rm;
          const p = [cx + Math.cos(a) * r, cy + Math.pow(u, 0.88) * len + 0.06 * sc, cz + Math.sin(a) * r];
          B.putLine(B.FUZZ, prev, p, [1.0, 0.24, 0.12], [1.0, 0.12, 0.10], 0.55, 0.42);
          if (u > 0.96) {
            B.putPt(p[0], p[1], p[2], [1.0, 0.88, 0.36], hero ? 6.2 : 4.2, 1.0);
            B.putGlow(p[0], p[1], p[2], [1.0, 0.78, 0.28], hero ? 24 : 14, 0.26);
          }
          prev = p;
        }
      }
    }
    addSpider(0, 0.02, 0.26, 0.96, true);
    [[-1.25, -0.58, -0.4], [-0.82, -0.78, -0.1], [-1.72, -0.38, -0.88], [0.80, -0.80, -0.05], [1.30, -0.48, -0.6], [0.42, -0.64, -1.08], [-0.46, -0.54, -1.2], [1.74, -0.38, -1.05]]
      .forEach(([x, y, z]) => addSpider(x, y, z, 0.52, false));
    for (let i = 0; i < 120; i++) B.putGlow(rnd(-2.2, 2.2), 0, rnd(-1.2, 0.8), [1.0, 0.78, 0.34], rnd(10, 22), rnd(0.32, 0.75), 1.5 + rand());
    return B.finalize({ dist: 4.15, target: [0, -0.05, 0], wind: 0.78, rise: true, fuzzAlpha: 1.0, dur: 11.0 });
  }

  const BUILDERS = { stargazer: buildStargazer, silk: buildSilk, mist: buildMist, lotus: buildLotus, lycoris: buildLycoris };
  const cache = {};
  let current = null, currentKey = "stargazer";
  let active = false, rafId = null, t = 0, last = performance.now();
  let autoLoop = true, showWeb = true, showFuzz = true, onDone = null;
  let mx = 0, my = 0, yaw = 0, pitch = 0.02;

  function loadScene(key) {
    if (!BUILDERS[key]) return;
    currentKey = key;
    if (!cache[key]) cache[key] = BUILDERS[key]();
    current = cache[key];
    t = 0;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(window.innerWidth * dpr), h = Math.floor(window.innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    return { w, h, dpr };
  }
  const persp = (f, a, n, fr) => { const s = 1 / Math.tan(f * 0.5), nf = 1 / (n - fr); return new Float32Array([s / a, 0, 0, 0, 0, s, 0, 0, 0, 0, (fr + n) * nf, -1, 0, 0, 2 * fr * n * nf, 0]); };
  const mul4 = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[j * 4 + i] = a[i] * b[j * 4] + a[4 + i] * b[j * 4 + 1] + a[8 + i] * b[j * 4 + 2] + a[12 + i] * b[j * 4 + 3]; return o; };
  const lookAt = (e, tg, u) => { const z = normV(subV(e, tg)), x = normV(crossV(u, z)), y = crossV(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dotV(x, e), -dotV(y, e), -dotV(z, e), 1]); };

  function bindPt(prog, buf) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const st = 9 * 4;
    ["aPos", "aCol", "aSize", "aAlpha", "aPhase"].forEach((nm, i) => {
      const l = gl.getAttribLocation(prog, nm); if (l < 0) return;
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, i < 2 ? 3 : 1, gl.FLOAT, false, st, (i === 0 ? 0 : i === 1 ? 3 : i === 2 ? 6 : i === 3 ? 7 : 8) * 4);
    });
  }
  function bindLn(prog, buf) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const st = 8 * 4;
    ["aPos", "aCol", "aAlpha", "aPhase"].forEach((nm, i) => {
      const l = gl.getAttribLocation(prog, nm); if (l < 0) return;
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, i < 2 ? 3 : 1, gl.FLOAT, false, st, (i === 0 ? 0 : i === 1 ? 3 : i === 2 ? 6 : 7) * 4);
    });
  }

  function frame(now) {
    if (!active || !current) { rafId = null; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    if (autoLoop && onDone && t > current.dur) { onDone(currentKey); return; }

    yaw += (mx * 0.24 + Math.sin(t * 0.26) * 0.04 - yaw) * 0.05;
    pitch += (0.02 + my * 0.14 + Math.cos(t * 0.2) * 0.02 - pitch) * 0.05;
    const { w, h, dpr } = resize(), aspect = w / Math.max(1, h);
    const dist = current.dist * (aspect < 0.9 ? 0.9 / aspect : 1.0);
    const tg = current.target;
    const eye = [tg[0] + dist * Math.cos(pitch) * Math.sin(yaw), tg[1] + dist * Math.sin(pitch), tg[2] + dist * Math.cos(pitch) * Math.cos(yaw)];
    const mvp = mul4(persp(0.74, aspect, 0.1, 40), lookAt(eye, tg, [0, 1, 0]));
    const sc = dpr * clamp(Math.min(w, h) / 760, 0.72, 1.55);

    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.enable(gl.DEPTH_TEST);

    // 1. Horizontal connecting filament web (CONN)
    if (showWeb && current.connCnt > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false); gl.useProgram(lineProg); bindLn(lineProg, current.connBuf);
      gl.uniformMatrix4fv(gl.getUniformLocation(lineProg, "uMVP"), false, mvp);
      gl.uniform1f(gl.getUniformLocation(lineProg, "uTime"), t); gl.uniform1f(gl.getUniformLocation(lineProg, "uWind"), current.wind);
      gl.uniform1f(gl.getUniformLocation(lineProg, "uAlphaMul"), 1.0); gl.uniform1f(gl.getUniformLocation(lineProg, "uFlutter"), 0.012);
      gl.drawArrays(gl.LINES, 0, current.connCnt);
    }
    // 2. Depth-tested velvet 3D point cloud (PTS)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true); gl.useProgram(ptProg); bindPt(ptProg, current.ptsBuf);
    gl.uniformMatrix4fv(gl.getUniformLocation(ptProg, "uMVP"), false, mvp);
    gl.uniform1f(gl.getUniformLocation(ptProg, "uTime"), t); gl.uniform1f(gl.getUniformLocation(ptProg, "uScale"), sc);
    gl.uniform1f(gl.getUniformLocation(ptProg, "uWind"), current.wind); gl.uniform1f(gl.getUniformLocation(ptProg, "uRise"), current.rise);
    gl.drawArrays(gl.POINTS, 0, current.ptsCnt);
    // 3. Silky glowing edge hair filaments (FUZZ)
    if (showFuzz && current.fuzzCnt > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false); gl.useProgram(lineProg); bindLn(lineProg, current.fuzzBuf);
      gl.uniformMatrix4fv(gl.getUniformLocation(lineProg, "uMVP"), false, mvp);
      gl.uniform1f(gl.getUniformLocation(lineProg, "uTime"), t); gl.uniform1f(gl.getUniformLocation(lineProg, "uWind"), current.wind);
      gl.uniform1f(gl.getUniformLocation(lineProg, "uAlphaMul"), current.fuzzAlpha); gl.uniform1f(gl.getUniformLocation(lineProg, "uFlutter"), 0.022);
      gl.drawArrays(gl.LINES, 0, current.fuzzCnt);
    }
    // 4. Additive throat / pollen / mist / ember glow halos (GLOW)
    if (current.glowCnt > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false); gl.useProgram(glowProg); bindPt(glowProg, current.glowBuf);
      gl.uniformMatrix4fv(gl.getUniformLocation(glowProg, "uMVP"), false, mvp);
      gl.uniform1f(gl.getUniformLocation(glowProg, "uTime"), t); gl.uniform1f(gl.getUniformLocation(glowProg, "uScale"), sc);
      gl.uniform1f(gl.getUniformLocation(glowProg, "uWind"), current.wind); gl.uniform1f(gl.getUniformLocation(glowProg, "uRise"), current.rise);
      gl.drawArrays(gl.POINTS, 0, current.glowCnt);
    }
    gl.depthMask(true);
    rafId = requestAnimationFrame(frame);
  }

  window.addEventListener("pointermove", (e) => {
    mx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    my = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  });
  window.addEventListener("resize", resize);

  window.BloomApp.hd = {
    select(key) { loadScene(key); this.setActive(true); },
    setActive(on) {
      active = on;
      canvas.classList.toggle("bg-layer-active", on);
      if (on) { if (!current) loadScene(currentKey); resize(); last = performance.now(); if (!rafId) rafId = requestAnimationFrame(frame); }
    },
    replay() { t = 0; },
    setAutoLoop(on) { autoLoop = on; },
    setShowWeb(on) { showWeb = on; },
    setShowFuzz(on) { showFuzz = on; },
    setOnDone(fn) { onDone = fn; }
  };
})();
