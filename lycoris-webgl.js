// Full-screen enlarged WebGL 3D Red Spider Lily Field (Lycoris radiata) backdrop
(function () {
  window.BloomApp = window.BloomApp || {};

  const canvas = document.getElementById("lycorisCanvas");
  const gl = canvas.getContext("webgl", { antialias: true, alpha: false });

  let active = false, rafId = null, t = 0, last = performance.now();
  let mx = 0, my = 0, yaw = 0, pitch = -0.14, zoom = 2.45;
  let autoLoop = true, onDone = null;
  let program = null, pointCount = 0;
  let uTime, uYaw, uPitch, uZoom, uAspect, uDpr;

  const VERT = `
    attribute vec3 aPos; attribute vec3 aColor; attribute float aSize;
    attribute float aOrder; attribute float aDelay; attribute float aKind; attribute vec3 aOrigin;
    uniform float uTime; uniform float uYaw; uniform float uPitch; uniform float uZoom; uniform float uAspect; uniform float uDpr;
    varying vec3 vColor; varying float vAlpha;
    void main() {
      float localT = max(0.0, uTime - aDelay);
      vec3 p = aPos; float alpha = 1.0;
      if (aKind < 0.5) {
        float grow = smoothstep(0.0, 1.35, localT);
        if (aOrder > grow + 0.04) { gl_Position = vec4(2.0,2.0,2.0,1.0); gl_PointSize = 0.0; vAlpha = 0.0; vColor = aColor; return; }
        alpha = smoothstep(aOrder - 0.05, aOrder + 0.06, grow);
      } else if (aKind < 1.5) {
        float open = smoothstep(1.05, 2.55, localT - aOrder * 0.35);
        if (open < 0.01) { gl_Position = vec4(2.0,2.0,2.0,1.0); gl_PointSize = 0.0; vAlpha = 0.0; vColor = aColor; return; }
        p = mix(aOrigin, aPos, pow(open, 0.72)); alpha = open;
      } else if (aKind < 2.5) {
        float shoot = smoothstep(1.85, 3.65, localT);
        if (aOrder > shoot + 0.03) { gl_Position = vec4(2.0,2.0,2.0,1.0); gl_PointSize = 0.0; vAlpha = 0.0; vColor = aColor; return; }
        alpha = smoothstep(aOrder - 0.04, aOrder + 0.05, shoot);
      } else {
        float cycle = fract(aOrder + uTime * 0.055);
        p.y = -1.6 + cycle * 3.8; p.x += sin(uTime * 0.7 + aDelay * 10.0) * 0.14; p.z += cos(uTime * 0.55 + aDelay * 8.0) * 0.12;
        alpha = smoothstep(0.0, 0.15, cycle) * (1.0 - smoothstep(0.8, 1.0, cycle)) * smoothstep(1.4, 3.2, uTime);
      }
      float swayW = max(0.0, p.y + 1.4) * 0.032;
      p.x += sin(uTime * 0.9 + p.z * 1.4 + aDelay) * swayW;
      p.z += cos(uTime * 0.7 + p.x * 1.2 + aDelay) * swayW * 0.5;
      float cy = cos(uYaw), sy = sin(uYaw);
      vec3 r1 = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
      float cp = cos(uPitch), sp = sin(uPitch);
      vec3 r2 = vec3(r1.x, r1.y * cp - r1.z * sp, r1.y * sp + r1.z * cp);
      float zCam = r2.z + uZoom;
      vec2 proj = (r2.xy * 1.9) / max(0.25, zCam); proj.x /= uAspect;
      gl_Position = vec4(proj, clamp((zCam - 0.5) / 8.0, -1.0, 1.0), 1.0);
      gl_PointSize = clamp(aSize * uDpr * (2.6 / max(0.45, zCam)), 1.0, 18.0);
      float tw = 0.85 + 0.15 * sin(uTime * 3.2 + aPos.x * 17.0 + aPos.y * 13.0);
      vColor = aColor * tw; vAlpha = alpha * clamp(1.3 - zCam * 0.12, 0.25, 1.0);
    }
  `;
  const FRAG = `
    precision mediump float; varying vec3 vColor; varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      if (d > 0.5) discard;
      gl_FragColor = vec4(vColor, pow(1.0 - d * 2.0, 1.8) * vAlpha);
    }
  `;

  function compile(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s;
  }

  let seed = 4242;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  function buildGeometry() {
    seed = 4242;
    const pos = [], col = [], sz = [], ord = [], del = [], kind = [], orig = [];
    const push = (x, y, z, r, g, b, s, o, d, k, ox, oy, oz) => {
      pos.push(x, y, z); col.push(r, g, b); sz.push(s); ord.push(o); del.push(d); kind.push(k); orig.push(ox, oy, oz);
    };

    function addLycoris(cx, cy, cz, scale, stemBottom, delay, isHero) {
      const stemPts = isHero ? 680 : 250, crookX = cx + 0.09 * scale * (rand() < 0.5 ? 1 : -1);
      for (let i = 0; i < stemPts; i++) {
        const u = i / stemPts, y = stemBottom + u * (cy - stemBottom);
        const crook = Math.pow(Math.max(0, (u - 0.86) / 0.14), 1.6), sx = cx + (crookX - cx) * crook * 0.5;
        const a = rand() * Math.PI * 2, rad = (0.022 + rand() * 0.016) * scale * (1 - u * 0.2);
        push(sx + Math.cos(a) * rad, y, cz + Math.sin(a) * rad, 0.22 + u * 0.26 + rand() * 0.12, 0.42 + u * 0.36 + rand() * 0.16, 0.12 + rand() * 0.08, isHero ? 3.5 : 2.5, u, delay, 0, cx, cy, cz);
      }
      for (let i = 0; i < 32; i++) {
        const a = rand() * Math.PI * 2, r = rand() * 0.04 * scale;
        push(cx + Math.cos(a) * r, cy + (rand() - 0.3) * 0.04 * scale, cz + Math.sin(a) * r, 1.0, 0.58, 0.14, isHero ? 4.4 : 3.2, 0.95, delay, 0, cx, cy, cz);
      }
      const floretCount = isHero ? 7 : 5, petalsPer = isHero ? 6 : 5, ptsPerPetal = isHero ? 88 : 40;
      for (let f = 0; f < floretCount; f++) {
        const fa = (f / floretCount) * Math.PI * 2, fx = cx + Math.cos(fa) * 0.04 * scale, fz = cz + Math.sin(fa) * 0.04 * scale, tilt = 0.32 + (f % 2) * 0.2;
        for (let p = 0; p < petalsPer; p++) {
          const pa = fa + ((p / petalsPer) - 0.5) * 1.45;
          for (let i = 0; i < ptsPerPetal; i++) {
            const u = i / (ptsPerPetal - 1), reach = Math.sin(u * Math.PI * 0.92) * 0.44 * scale + (u > 0.65 ? -(u - 0.65) * 0.18 * scale : 0);
            const yArch = (Math.sin(u * Math.PI * 1.15) * 0.24 - Math.pow(u, 1.9) * 0.38 + tilt * 0.14 * (1 - u)) * scale;
            const wave = Math.sin(u * 20 + p * 1.7 + f) * 0.036 * scale, sp = (rand() - 0.5) * 0.048 * scale * (0.4 + Math.sin(u * Math.PI));
            const coreMix = Math.pow(1 - Math.min(1, u * 2.1), 1.8);
            push(fx + Math.cos(pa) * reach - Math.sin(pa) * (wave + sp), cy + yArch + (rand() - 0.5) * 0.025 * scale, fz + Math.sin(pa) * reach + Math.cos(pa) * (wave + sp), 0.96, 0.09 + coreMix * 0.68 + rand() * 0.06, 0.08 + coreMix * 0.12 + rand() * 0.04, isHero ? 3.4 : 2.5, u, delay, 1, cx, cy, cz);
          }
        }
      }
      for (let i = 0; i < (isHero ? 240 : 75); i++) {
        const a = rand() * Math.PI * 2, e = (rand() - 0.5) * Math.PI, rad = Math.pow(rand(), 0.8) * 0.16 * scale;
        push(cx + Math.cos(a) * Math.cos(e) * rad, cy + Math.sin(e) * rad * 0.7 + 0.04 * scale, cz + Math.sin(a) * Math.cos(e) * rad, 1.0, 0.72 + rand() * 0.25, 0.18 + rand() * 0.12, isHero ? 3.6 : 2.7, 0.15, delay, 1, cx, cy, cz);
      }
      const stCount = isHero ? 24 : 11, stSteps = isHero ? 58 : 26;
      for (let s = 0; s < stCount; s++) {
        const a = (s / stCount) * Math.PI * 2 + (rand() - 0.5) * 0.28, len = (isHero ? 1.15 : 0.78) * scale * (0.78 + rand() * 0.45), radMax = (isHero ? 0.82 : 0.55) * scale * (0.68 + rand() * 0.55);
        for (let i = 0; i < stSteps; i++) {
          const u = i / (stSteps - 1), rad = Math.pow(u, 0.75) * radMax, anther = u > 0.94;
          push(cx + Math.cos(a) * rad, cy + Math.pow(u, 0.88) * len + 0.06 * scale, cz + Math.sin(a) * rad, 1.0, anther ? 0.85 : 0.12 + (1 - u) * 0.22, anther ? 0.34 : 0.1, anther ? (isHero ? 5.8 : 4.0) : (isHero ? 2.2 : 1.8), u, delay, 2, cx, cy, cz);
        }
      }
    }

    addLycoris(0.0, 0.02, 0.24, 0.98, -1.65, 0.0, true);
    [
      { x: -1.18, y: -0.52, z: -0.45, s: 0.54, d: 1.35 }, { x: -0.78, y: -0.68, z: -0.15, s: 0.48, d: 1.65 },
      { x: -1.66, y: -0.32, z: -0.92, s: 0.48, d: 1.95 }, { x: 0.76,  y: -0.72, z: -0.08, s: 0.52, d: 1.50 },
      { x: 1.24,  y: -0.42, z: -0.62, s: 0.52, d: 1.85 }, { x: 0.38,  y: -0.58, z: -1.12, s: 0.46, d: 2.05 },
      { x: -0.42, y: -0.48, z: -1.25, s: 0.48, d: 2.15 }, { x: 1.72,  y: -0.34, z: -1.10, s: 0.46, d: 2.30 }
    ].forEach((c) => addLycoris(c.x, c.y, c.z, c.s, -1.65, c.d, false));

    for (let i = 0; i < 190; i++) push((rand() - 0.5) * 4.6, -1.5 + rand() * 3.2, (rand() - 0.5) * 2.8, 1.0, 0.78 + rand() * 0.18, 0.35 + rand() * 0.25, 2.6 + rand() * 2.6, rand(), rand() * 2.0, 3, 0, 0, 0);

    pointCount = pos.length / 3;
    const bind = (name, data, size) => {
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(program, name); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    bind("aPos", pos, 3); bind("aColor", col, 3); bind("aSize", sz, 1); bind("aOrder", ord, 1); bind("aDelay", del, 1); bind("aKind", kind, 1); bind("aOrigin", orig, 3);
  }

  function init() {
    if (!gl) return;
    program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    gl.useProgram(program);
    uTime = gl.getUniformLocation(program, "uTime");
    uYaw = gl.getUniformLocation(program, "uYaw");
    uPitch = gl.getUniformLocation(program, "uPitch");
    uZoom = gl.getUniformLocation(program, "uZoom");
    uAspect = gl.getUniformLocation(program, "uAspect");
    uDpr = gl.getUniformLocation(program, "uDpr");
    buildGeometry();
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  }

  function resize() {
    if (!gl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function frame(now) {
    if (!active || !gl) { rafId = null; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;

    if (autoLoop && onDone && t > 8.2) {
      t = 0;
      onDone();
      return;
    }

    yaw += (mx * 0.35 + Math.sin(t * 0.24) * 0.16 - yaw) * 0.05;
    pitch += (-0.14 + my * 0.16 - pitch) * 0.05;

    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniform1f(uTime, t); gl.uniform1f(uYaw, yaw); gl.uniform1f(uPitch, pitch); gl.uniform1f(uZoom, zoom);
    gl.uniform1f(uAspect, canvas.width / Math.max(1, canvas.height));
    gl.uniform1f(uDpr, Math.min(window.devicePixelRatio || 1, 2));
    gl.drawArrays(gl.POINTS, 0, pointCount);
    rafId = requestAnimationFrame(frame);
  }

  window.addEventListener("pointermove", (e) => {
    mx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    my = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  });
  window.addEventListener("resize", resize);
  init();
  resize();

  function setActive(on) {
    active = on;
    canvas.classList.toggle("bg-layer-active", on);
    if (on) {
      resize();
      t = 0;
      last = performance.now();
      if (!rafId) rafId = requestAnimationFrame(frame);
    }
  }
  function replay() { t = 0; }
  function setAutoLoop(on) { autoLoop = on; }
  function setOnDone(fn) { onDone = fn; }

  window.BloomApp.lycoris = { setActive, replay, setAutoLoop, setOnDone };
})();
