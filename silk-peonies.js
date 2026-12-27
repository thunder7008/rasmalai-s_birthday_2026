// Full-screen Silk-Thread Peonies (inspired by diamondart.dev reel)
// 3 lush multi-layered peony/rose blooms on muted maroon stems drawn in fine silky string-art striations
// (deep magenta-rose -> blush pink -> peach -> cream ridges) surrounded by swirling luminous wisps.
(function () {
  window.BloomApp = window.BloomApp || {};

  const canvas = document.getElementById("silkCanvas");
  const ctx = canvas.getContext("2d");

  let W = 0, H = 0, DPR = 1;
  let active = false, rafId = null;
  let t = 0, last = performance.now();
  let autoLoop = true, onDone = null;
  const CYCLE_DUR = 10.5;

  let stems = [];
  let petals = []; // silky radial/ruffled fiber curves
  let strands = []; // ethereal swirling glowing wisps
  let sparks = [];

  let seed = 314159;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const lerp = (a, b, u) => a + (b - a) * u;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const lerpCol = (c1, c2, u) => [
    Math.round(lerp(c1[0], c2[0], u)),
    Math.round(lerp(c1[1], c2[1], u)),
    Math.round(lerp(c1[2], c2[2], u))
  ];

  const PAL = {
    deep: [118, 22, 54],
    pink: [224, 92, 134],
    peach: [246, 178, 162],
    cream: [255, 240, 232]
  };

  function addStem(bx, by, tx, ty, delay) {
    const cx = lerp(bx, tx, 0.48) + (rand() - 0.5) * 0.14;
    const cy = lerp(by, ty, 0.5);
    const fibers = [];
    for (let f = 0; f < 9; f++) {
      const ox = (f - 4) * 0.0055;
      fibers.push({ bx: bx + ox, by, cx: cx + ox * 0.8, cy, tx: tx + ox * 0.6, ty, col: f % 2 === 0 ? [128, 48, 66] : [178, 92, 108] });
    }
    stems.push({ fibers, delay });
  }

  function addSilkPeony(hx, hy, radius, layers, baseDelay, tilt) {
    // Build concentric layers of ruffled striated silk petals
    for (let l = 0; l < layers; l++) {
      const lf = l / Math.max(1, layers - 1); // 0 inner -> 1 outer
      const count = 5 + Math.floor(lf * 7);
      const rLayer = radius * (0.26 + lf * 0.78);
      for (let p = 0; p < count; p++) {
        const ang = (p / count) * Math.PI * 2 + l * 0.55 + (rand() - 0.5) * 0.18;
        const pSpread = (0.48 + (1 - lf) * 0.14) * (Math.PI * 2 / count) * 1.45;
        const ruffleSeed = rand() * 12;
        const fibers = [];
        const nFib = 12 + Math.floor(lf * 6);
        for (let fi = 0; fi < nFib; fi++) {
          const ff = fi / (nFib - 1); // 0 base -> 1 rim
          const fAngSpan = pSpread * (0.55 + 0.45 * Math.sin(ff * Math.PI * 0.75));
          const rBase = rLayer * (0.22 + ff * 0.8);
          const pts = [];
          const segs = 12;
          for (let s = 0; s <= segs; s++) {
            const su = s / segs; // across petal width
            const a = ang + (su - 0.5) * fAngSpan;
            const notch = 1 - Math.exp(-Math.pow((su - 0.5) * 5.2, 2)) * 0.08 * ff;
            const ruffle = Math.sin(su * 13 + ruffleSeed + l) * (0.04 + ff * 0.06) * rLayer;
            const r = (rBase + ruffle) * notch;
            const px = hx + Math.cos(a) * r;
            const py = hy + Math.sin(a) * r * (0.86 + Math.sin(tilt) * 0.14);
            pts.push([px, py]);
          }
          // Color blends deep magenta-rose in crevices -> blush -> peach -> cream ridges
          let col = ff < 0.45 ? lerpCol(PAL.deep, PAL.pink, ff / 0.45)
            : ff < 0.82 ? lerpCol(PAL.pink, PAL.peach, (ff - 0.45) / 0.37)
            : lerpCol(PAL.peach, PAL.cream, (ff - 0.82) / 0.18);
          if (ff > 0.9) col = lerpCol(col, [255, 250, 246], 0.58);
          fibers.push({ pts, col, w: ff > 0.88 ? 1.15 : 0.72, a: ff > 0.85 ? 0.78 : 0.44 + ff * 0.24 });
        }
        petals.push({ hx, hy, fibers, delay: baseDelay + lf * 1.45 + (p / count) * 0.22 });
      }
    }

    // Swirling ethereal glowing strands & wisps around each flower head
    const strandCount = 26;
    for (let i = 0; i < strandCount; i++) {
      strands.push({
        hx, hy,
        r0: radius * (0.45 + rand() * 0.7),
        a0: rand() * Math.PI * 2,
        span: (0.8 + rand() * 1.4) * (rand() < 0.5 ? 1 : -1),
        wave: 0.08 + rand() * 0.14,
        phase: rand() * Math.PI * 2,
        col: i % 3 === 0 ? [255, 232, 240] : (i % 2 === 0 ? [255, 198, 214] : [248, 216, 196]),
        delay: baseDelay + 1.55 + rand() * 1.1
      });
    }

    for (let i = 0; i < 24; i++) {
      sparks.push({
        x: hx + (rand() - 0.5) * radius * 2.4,
        y: hy + (rand() - 0.5) * radius * 2.2,
        phase: rand() * Math.PI * 2,
        sz: 1.0 + rand() * 1.8
      });
    }
  }

  function buildScene() {
    seed = 314159;
    stems = []; petals = []; strands = []; sparks = [];

    // 3 blooms matching diamondart.dev composition
    addStem(-0.04, 1.05, 0.06, -0.52, 0.0);    // tall top center-right
    addStem(-0.07, 1.05, -0.44, -0.14, 0.15);  // mid-upper left
    addStem(0.02, 1.05, 0.28, 0.18, 0.28);     // large lower-right hero

    addSilkPeony(0.07, -0.50, 0.30, 5, 0.45, 0.35);
    addSilkPeony(-0.44, -0.12, 0.33, 5, 0.72, 0.15);
    addSilkPeony(0.28, 0.18, 0.40, 6, 0.96, 0.05);
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function render(now) {
    if (!active) { rafId = null; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;

    if (autoLoop && onDone && t > CYCLE_DUR) {
      t = 0;
      onDone();
      return;
    }

    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);

    const scale = Math.min(W, H) * 0.56;
    const cx = W * 0.5, cy = H * 0.52;
    const swayX = Math.sin(t * 0.75) * 0.026;
    const swayY = Math.cos(t * 0.62) * 0.012;

    const toScreen = (x, y) => [cx + (x + swayX * (1 - y) * 0.7) * scale, cy + (y + swayY) * scale];

    // Stems
    stems.forEach((st) => {
      const p = clamp((t - st.delay) / 0.9, 0, 1);
      if (p <= 0) return;
      ctx.lineWidth = 1.6;
      st.fibers.forEach((f) => {
        const tx = lerp(f.bx, f.tx, p), ty = lerp(f.by, f.ty, p);
        const cxm = lerp(f.bx, f.cx, p), cym = lerp(f.by, f.cy, p);
        const [x0, y0] = toScreen(f.bx, f.by);
        const [xc, yc] = toScreen(cxm, cym);
        const [x1, y1] = toScreen(tx, ty);
        ctx.strokeStyle = `rgba(${f.col[0]},${f.col[1]},${f.col[2]},0.78)`;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(xc, yc, x1, y1); ctx.stroke();
      });
    });

    // Soft glowing halos behind blooms
    [[0.07, -0.50, 0.36], [-0.44, -0.12, 0.40], [0.28, 0.18, 0.48]].forEach(([hx, hy, hr]) => {
      const p = clamp((t - 1.4) / 2.2, 0, 1);
      if (p <= 0) return;
      const [sx, sy] = toScreen(hx, hy);
      const g = ctx.createRadialGradient(sx, sy, 8, sx, sy, hr * scale * 1.15);
      g.addColorStop(0, `rgba(255,190,210,${(0.18 * p).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(182,58,98,${(0.08 * p).toFixed(3)})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    });

    // Silky striated petals
    petals.forEach((pt) => {
      const p = clamp((t - pt.delay) / 0.85, 0, 1);
      if (p <= 0) return;
      const breathe = 1 + Math.sin(t * 1.3 + pt.delay * 2) * 0.018;
      pt.fibers.forEach((f) => {
        ctx.strokeStyle = `rgba(${f.col[0]},${f.col[1]},${f.col[2]},${(f.a * p).toFixed(2)})`;
        ctx.lineWidth = f.w;
        ctx.beginPath();
        f.pts.forEach(([px, py], i) => {
          const ex = pt.hx + (px - pt.hx) * (0.28 + 0.72 * p) * breathe;
          const ey = pt.hy + (py - pt.hy) * (0.28 + 0.72 * p) * breathe;
          const [sx, sy] = toScreen(ex, ey);
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
      });
    });

    // Ethereal swirling hair-like light strands
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    strands.forEach((s) => {
      const p = clamp((t - s.delay) / 1.4, 0, 1);
      if (p <= 0) return;
      const alpha = p * (0.24 + 0.14 * Math.sin(t * 1.8 + s.phase));
      ctx.strokeStyle = `rgba(${s.col[0]},${s.col[1]},${s.col[2]},${alpha.toFixed(3)})`;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      for (let i = 0; i <= 18; i++) {
        const u = (i / 18) * p;
        const a = s.a0 + u * s.span + t * 0.12 * (s.span > 0 ? 1 : -1);
        const r = s.r0 * (0.9 + Math.sin(u * Math.PI * 2 + s.phase) * s.wave);
        const [sx, sy] = toScreen(s.hx + Math.cos(a) * r, s.hy + Math.sin(a) * r * 0.9);
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    });
    ctx.restore();

    // Subtle floating sparks
    sparks.forEach((sp) => {
      const p = clamp((t - 2.0) / 1.4, 0, 1);
      if (p <= 0) return;
      const tw = 0.3 + 0.7 * Math.abs(Math.sin(t * 2.2 + sp.phase));
      const [sx, sy] = toScreen(sp.x, sp.y - Math.sin(t * 0.6 + sp.phase) * 0.04);
      ctx.fillStyle = `rgba(255,232,226,${(tw * p * 0.7).toFixed(2)})`;
      ctx.fillRect(sx - sp.sz * 0.5, sy - sp.sz * 0.5, sp.sz, sp.sz);
    });

    rafId = requestAnimationFrame(render);
  }

  window.addEventListener("resize", resize);
  buildScene();
  resize();

  function setActive(on) {
    active = on;
    canvas.classList.toggle("bg-layer-active", on);
    if (on) { resize(); t = 0; last = performance.now(); if (!rafId) rafId = requestAnimationFrame(render); }
  }
  function replay() { t = 0; }
  function setAutoLoop(on) { autoLoop = on; }
  function setOnDone(fn) { onDone = fn; }

  window.BloomApp.silk = { setActive, replay, setAutoLoop, setOnDone };
})();
