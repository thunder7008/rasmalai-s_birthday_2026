// v3-horizontal-fullbloom: Horizontal organic tapered vines sweeping left-to-right across all panels,
// with veined leaves, coiled tendrils, stippled moss specks, hanging point-cloud bouquets, starlight & falling petals.
(function () {
  window.ScrapbookFX = window.ScrapbookFX || {};

  // ---------- 1. Ambient twinkling starlight ----------
  const starCanvas = document.getElementById("starlightCanvas");
  const starCtx = starCanvas.getContext("2d");
  let stars = [];

  function initStars() {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    starCanvas.width = Math.floor(w * dpr);
    starCanvas.height = Math.floor(h * dpr);
    starCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars = [];
    const count = Math.min(180, Math.floor((w * h) / 9000));
    for (let i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * w, y: Math.random() * h,
        r: 0.75 + Math.random() * 1.65,
        tw: Math.random() * Math.PI * 2,
        sp: 0.6 + Math.random() * 1.6,
        gold: Math.random() < 0.36
      });
    }
  }

  // ---------- 2. Falling petals & golden pollen ----------
  const petalCanvas = document.getElementById("fallingPetalsCanvas");
  const petalCtx = petalCanvas.getContext("2d");
  let fallingPetals = [];

  const PETAL_COLORS = [
    [255, 186, 204], [238, 72, 92], [255, 224, 162],
    [255, 240, 244], [198, 164, 246], [152, 210, 255]
  ];

  function spawnPetal(w, h, randomY) {
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : -18 - Math.random() * 40,
      vy: 14 + Math.random() * 24,
      vx: -12 + Math.random() * 24,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 1.15,
      sz: 2.5 + Math.random() * 5.0,
      sway: Math.random() * Math.PI * 2,
      col: PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)],
      isSpark: Math.random() < 0.35
    };
  }

  function initPetals() {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    petalCanvas.width = Math.floor(w * dpr);
    petalCanvas.height = Math.floor(h * dpr);
    petalCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fallingPetals = [];
    const total = w >= 1100 ? 54 : 36;
    for (let i = 0; i < total; i++) fallingPetals.push(spawnPetal(w, h, true));
  }

  let lastFxTime = performance.now();
  function fxLoop(now) {
    const dt = Math.min(0.05, (now - lastFxTime) / 1000);
    lastFxTime = now;
    const w = window.innerWidth, h = window.innerHeight;

    starCtx.clearRect(0, 0, w, h);
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const tw = 0.25 + 0.75 * Math.abs(Math.sin(now * 0.0012 * s.sp + s.tw));
      starCtx.fillStyle = s.gold
        ? `rgba(255, 224, 174, ${(tw * 0.78).toFixed(2)})`
        : `rgba(255, 255, 255, ${(tw * 0.68).toFixed(2)})`;
      starCtx.fillRect(s.x - s.r * 0.5, s.y - s.r * 0.5, s.r, s.r);
      if (tw > 0.86 && s.r > 1.2) {
        starCtx.fillRect(s.x - s.r * 2.2, s.y - 0.4, s.r * 4.4, 0.8);
        starCtx.fillRect(s.x - 0.4, s.y - s.r * 2.2, 0.8, s.r * 4.4);
      }
    }

    petalCtx.clearRect(0, 0, w, h);
    for (let i = 0; i < fallingPetals.length; i++) {
      const p = fallingPetals[i];
      p.y += p.vy * dt;
      p.x += (p.vx + Math.sin(now * 0.001 + p.sway) * 14) * dt;
      p.rot += p.vrot * dt;
      if (p.y > h + 24) { fallingPetals[i] = spawnPetal(w, h, false); continue; }
      if (p.x < -24) p.x = w + 18;
      if (p.x > w + 24) p.x = -18;
      const c = p.col;
      if (p.isSpark) {
        const a = 0.35 + 0.42 * Math.sin(now * 0.003 + p.sway);
        petalCtx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(2)})`;
        petalCtx.beginPath(); petalCtx.arc(p.x, p.y, p.sz * 0.4, 0, Math.PI * 2); petalCtx.fill();
      } else {
        petalCtx.save(); petalCtx.translate(p.x, p.y); petalCtx.rotate(p.rot);
        petalCtx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},0.52)`;
        petalCtx.beginPath(); petalCtx.ellipse(0, 0, p.sz, p.sz * 0.5, 0, 0, Math.PI * 2); petalCtx.fill();
        petalCtx.restore();
      }
    }
    requestAnimationFrame(fxLoop);
  }

  // ---------- 3. Hanging mini point-cloud blossoms ----------
  function drawMiniBouquet(canvas, kind, seedShift) {
    const size = 240, dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr; canvas.height = size * dpr;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const cx = size * 0.5;
    let seed = kind.charCodeAt(0) * 197 + kind.length * 41 + (seedShift || 0) * 73;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const dot = (x, y, r, col, a) => { ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${a})`; ctx.fillRect(x - r * 0.5, y - r * 0.5, r, r); };

    const auraMap = {
      lily: "255,196,214", rose: "235,62,92", sunflower: "255,212,72",
      lavender: "184,140,255", hydrangea: "136,196,255",
      "spider-lily": "255,68,52", lycoris: "255,58,48", mixed: "255,214,196",
      silk: "255,190,204", mist: "255,112,178", lotus: "255,218,136", stargazer: "248,96,158"
    };
    const aura = ctx.createRadialGradient(cx, 126, 8, cx, 126, 98);
    aura.addColorStop(0, `rgba(${auraMap[kind] || "255,210,220"},0.24)`);
    aura.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = aura; ctx.fillRect(0, 0, size, size);

    [[-48, 114], [-22, 128], [0, 108], [22, 128], [48, 114]].forEach(([ox, ty]) => {
      for (let i = 0; i < 44; i++) {
        const t = i / 43;
        dot(cx + ox * Math.pow(t, 0.88) + Math.sin(t * 7 + ox) * 3, 6 + t * (ty - 6), 2.2, [92 + t * 58, 172 + t * 42, 86], 0.86);
      }
    });

    const drawLily = (hx, hy, rad, c1, c2, c3) => {
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2 + 0.2;
        for (let i = 0; i < 82; i++) {
          const u = Math.pow(rand(), 0.78), v = (rand() - 0.5) * 2, w = Math.sin(u * Math.PI) * rad * 0.38;
          dot(hx + Math.cos(a) * u * rad - Math.sin(a) * v * w, hy + Math.sin(a) * u * rad + Math.cos(a) * v * w, 2.2, u < 0.32 ? c1 : u < 0.74 ? c2 : c3, 0.94);
        }
      }
      dot(hx, hy, 5.2, [255, 228, 128], 1);
    };
    const drawRose = (hx, hy, rad, cDark, cMid, cRim) => {
      for (let i = 0; i < 300; i++) {
        const t = i / 300, r = Math.sqrt(t) * rad, a = i * 2.39996;
        dot(hx + Math.cos(a) * r, hy + Math.sin(a) * r, 2.4, t < 0.32 ? cDark : t < 0.72 ? cMid : cRim, 0.94);
      }
    };
    const drawSun = (hx, hy, rad) => {
      for (let i = 0; i < 150; i++) { const t = i / 150, r = Math.sqrt(t) * rad * 0.42, a = i * 2.39996; dot(hx + Math.cos(a) * r, hy + Math.sin(a) * r, 2.4, [104 + t * 80, 50 + t * 42, 14], 0.96); }
      for (let p = 0; p < 16; p++) { const a = (p / 16) * Math.PI * 2; for (let i = 0; i < 20; i++) { const u = rand(), r = rad * (0.38 + u * 0.64); dot(hx + Math.cos(a) * r + (rand() - 0.5) * 5, hy + Math.sin(a) * r + (rand() - 0.5) * 5, 2.5, [255, 194 + u * 42, 34], 0.96); } }
    };
    const drawHydr = (hx, hy, rad, c1, c2) => {
      for (let i = 0; i < 300; i++) {
        const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * rad, m = rand();
        dot(hx + Math.cos(a) * r, hy + Math.sin(a) * r, 2.8, [Math.round(c1[0] + (c2[0] - c1[0]) * m), Math.round(c1[1] + (c2[1] - c1[1]) * m), Math.round(c1[2] + (c2[2] - c1[2]) * m)], 0.94);
      }
    };
    const drawSpider = (hx, hy, rad) => {
      for (let p = 0; p < 16; p++) {
        const a = (p / 16) * Math.PI * 2;
        for (let i = 0; i < 24; i++) { const u = i / 23, r = u * rad; dot(hx + Math.cos(a) * r, hy + Math.sin(a) * r, 2.0, [255, 165 * (1 - u) + 26, 30], 0.94); }
        const sl = rad * (1.25 + rand() * 0.5);
        for (let i = 0; i < 18; i++) { const u = i / 17; dot(hx + Math.cos(a) * u * sl * 0.85, hy + Math.sin(a) * u * sl * 0.6 + u * u * 24, u > 0.92 ? 4 : 1.5, u > 0.92 ? [255, 226, 112] : [255, 42, 34], 0.94); }
      }
    };

    if (kind === "lily" || kind === "stargazer" || kind === "mist") { drawLily(cx - 38, 114, 38, [255,220,120], [255,114,64], [234,68,54]); drawLily(cx + 38, 118, 36, [255,232,210], [242,62,152], [198,38,122]); drawLily(cx, 152, 40, [255,240,165], [252,218,48], [236,174,34]); }
    else if (kind === "rose" || kind === "silk") { drawRose(cx - 36, 118, 32, [110,8,24], [222,24,52], [255,196,214]); drawRose(cx + 36, 120, 32, [110,8,24], [222,24,52], [255,196,214]); drawRose(cx, 152, 38, [116,10,26], [236,36,64], [255,220,230]); }
    else if (kind === "lotus") { drawLily(cx, 134, 46, [255,250,208], [255,204,116], [255,244,232]); }
    else if (kind === "sunflower") { drawSun(cx - 38, 122, 34); drawSun(cx + 38, 124, 34); drawSun(cx, 158, 40); }
    else if (kind === "lavender") {
      [[-42, 108], [-20, 118], [0, 124], [20, 118], [42, 108]].forEach(([ox, ty]) => {
        for (let i = 0; i < 110; i++) { const u = rand(); dot(cx + ox + (rand() - 0.5) * 20, ty - 8 + u * 68, 2.7, [118 + u * 102, 82 + u * 102, 202 + u * 53], 0.94); }
      });
    } else if (kind === "hydrangea") { drawHydr(cx - 38, 122, 36, [212,68,152], [255,198,232]); drawHydr(cx + 38, 124, 36, [186,56,148], [255,186,234]); drawHydr(cx, 158, 38, [58,144,236], [202,238,255]); }
    else if (kind === "spider-lily" || kind === "lycoris") { drawSpider(cx, 126, 44); drawSpider(cx - 42, 156, 28); drawSpider(cx + 42, 154, 28); }
    else { drawSun(cx + 34, 116, 30); drawHydr(cx - 34, 122, 30, [58,144,236], [208,240,255]); drawRose(cx - 14, 158, 32, [118,10,26], [234,34,62], [255,206,222]); drawLily(cx + 22, 158, 28, [255,232,165], [242,68,128], [255,182,206]); }
  }

  // ---------- 4. Horizontal Organic Tapered Vine Helpers ----------
  function makeRng(seedStart) {
    let s = seedStart >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  function sampleHorizontalVine(totalW, baseY, amp, seedVal, steps) {
    const rng = makeRng(seedVal);
    const knots = [{ x: -24, y: baseY }];
    const numKnots = 18;
    for (let i = 1; i <= numKnots; i++) {
      const u = i / numKnots;
      const x = Math.min(totalW + 24, (u + (rng() - 0.5) * 0.025) * totalW);
      const y = baseY + Math.sin(u * Math.PI * 5 + seedVal) * amp + (rng() - 0.5) * amp * 0.85;
      knots.push({ x, y });
    }
    const pts = [], totalSegs = knots.length - 1, perSeg = Math.max(8, Math.round(steps / totalSegs));
    const pA = rng() * 10, pB = rng() * 10, pC = rng() * 10;
    for (let i = 0; i < totalSegs; i++) {
      const p0 = knots[Math.max(0, i - 1)], p1 = knots[i], p2 = knots[i + 1], p3 = knots[Math.min(knots.length - 1, i + 2)];
      for (let j = 0; j < perSeg; j++) {
        const t = j / perSeg, t2 = t * t, t3 = t2 * t;
        let x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
        let y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
        const u = (i + t) / totalSegs;
        y += Math.sin(u * 48 + pA) * 7.5 + Math.sin(u * 108 + pB) * 3.4 + Math.cos(u * 190 + pC) * 1.4;
        pts.push({ x, y, u });
      }
    }
    const last = knots[knots.length - 1];
    pts.push({ x: last.x, y: last.y, u: 1 });
    return pts;
  }

  function buildTaperedRibbon(pts, baseWidth, tipWidth, seedVal) {
    const rng = makeRng(seedVal), left = [], right = [], rim = [];
    const p1 = rng() * 12, p2 = rng() * 12;
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next.x - prev.x, dy = next.y - prev.y, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len, u = pts[i].u;
      const taper = baseWidth + (tipWidth - baseWidth) * Math.pow(u, 0.85);
      const nodeSwell = Math.pow(Math.max(0, Math.sin(u * 66 + p1)), 6) * taper * 0.48;
      const gnarl = 1 + Math.sin(u * 140 + p2) * 0.16;
      const half = Math.max(0.55, (taper * gnarl + nodeSwell) * 0.5);
      left.push([pts[i].x + nx * half, pts[i].y + ny * half]);
      right.push([pts[i].x - nx * half, pts[i].y - ny * half]);
      rim.push([pts[i].x + nx * (half * 0.42), pts[i].y + ny * (half * 0.42)]);
    }
    let dRibbon = `M ${left[0][0].toFixed(1)} ${left[0][1].toFixed(1)}`;
    for (let i = 1; i < left.length; i++) dRibbon += ` L ${left[i][0].toFixed(1)} ${left[i][1].toFixed(1)}`;
    for (let i = right.length - 1; i >= 0; i--) dRibbon += ` L ${right[i][0].toFixed(1)} ${right[i][1].toFixed(1)}`;
    dRibbon += " Z";
    let dRim = `M ${rim[0][0].toFixed(1)} ${rim[0][1].toFixed(1)}`;
    for (let i = 1; i < rim.length; i += 2) dRim += ` L ${rim[i][0].toFixed(1)} ${rim[i][1].toFixed(1)}`;
    return { dRibbon, dRim };
  }

  function makeCoilTendril(dirY, len, curls, seedVal) {
    const rng = makeRng(seedVal);
    let d = "M 0 0";
    for (let i = 1; i <= 32; i++) {
      const t = i / 32, spR = (t > 0.36 ? (t - 0.36) / 0.64 : 0) * (10 + rng() * 2.5);
      const a = t * Math.PI * 2 * curls;
      d += ` L ${(len * t * 0.62 + Math.cos(a) * spR).toFixed(1)} ${(dirY * len * t * 0.85 + Math.sin(a) * spR).toFixed(1)}`;
    }
    return d;
  }

  function makeVeinedLeaf(ns, size, side, shadeIdx) {
    const g = document.createElementNS(ns, "g");
    const fills = ["#366838", "#488446", "#599b52", "#2f5c34", "#68ad5a"];
    const blade = document.createElementNS(ns, "path");
    blade.setAttribute("d", `M 0 0 C ${side * 10 * size},${-14 * size} ${side * 34 * size},${-19 * size} ${side * 48 * size},${-1 * size} C ${side * 35 * size},${16 * size} ${side * 12 * size},${11 * size} 0 0 Z`);
    blade.setAttribute("fill", fills[shadeIdx % fills.length]);
    blade.setAttribute("stroke", shadeIdx % 2 === 0 ? "#9ad886" : "#7dc270");
    blade.setAttribute("stroke-width", "0.75"); blade.setAttribute("stroke-opacity", "0.42");
    g.appendChild(blade);
    const vein = document.createElementNS(ns, "path");
    vein.setAttribute("d", `M ${side * 2 * size} 0 Q ${side * 24 * size} ${-2 * size} ${side * 43 * size} ${-1 * size} M ${side * 14 * size} ${-1 * size} L ${side * 20 * size} ${-8 * size} M ${side * 18 * size} 0 L ${side * 25 * size} ${7 * size}`);
    vein.setAttribute("fill", "none"); vein.setAttribute("stroke", "#a8e094"); vein.setAttribute("stroke-width", "0.85"); vein.setAttribute("stroke-opacity", "0.46");
    g.appendChild(vein);
    return g;
  }

  const HANG_SPECS = [
    { fracX: 0.04, kind: "lily" }, { fracX: 0.13, kind: "rose" },
    { fracX: 0.22, kind: "sunflower" }, { fracX: 0.31, kind: "lavender" },
    { fracX: 0.40, kind: "hydrangea" }, { fracX: 0.49, kind: "mixed" },
    { fracX: 0.58, kind: "spider-lily" }, { fracX: 0.67, kind: "silk" },
    { fracX: 0.76, kind: "mist" }, { fracX: 0.85, kind: "lotus" },
    { fracX: 0.92, kind: "lycoris" }, { fracX: 0.97, kind: "stargazer" }
  ];

  let revealRect = null, totalTrackW = 4000, leafEls = [], podEls = [];

  function buildVine() {
    const track = document.getElementById("hTrack");
    const svg = document.getElementById("vineSvg");
    const wrap = document.getElementById("hangingBouquets");
    if (!track || !svg || !wrap) return;

    const w = track.scrollWidth || window.innerWidth * 5;
    const h = track.clientHeight || window.innerHeight;
    totalTrackW = w;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("width", w); svg.setAttribute("height", h);

    // Top sweeping canopy vine + lower trailing border vine across the ENTIRE horizontal scroll
    const topPts = sampleHorizontalVine(w, Math.max(54, h * 0.08), Math.min(46, h * 0.055), 1019, 440);
    const botPts = sampleHorizontalVine(w, h - Math.max(66, h * 0.095), Math.min(38, h * 0.045), 2081, 380);

    const topRib = buildTaperedRibbon(topPts, 11.0, 3.0, 313);
    const botRib = buildTaperedRibbon(botPts, 8.2, 2.2, 719);

    const ns = "http://www.w3.org/2000/svg";
    svg.innerHTML = `
      <defs>
        <linearGradient id="vineBarkGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#4e8f48" /><stop offset="35%" stop-color="#366b38" />
          <stop offset="70%" stop-color="#2c5830" /><stop offset="100%" stop-color="#4a3c2e" />
        </linearGradient>
        <linearGradient id="vineRimGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#b8ea9e" stop-opacity="0.78" />
          <stop offset="55%" stop-color="#76c26c" stop-opacity="0.58" />
          <stop offset="100%" stop-color="#d89d76" stop-opacity="0.62" />
        </linearGradient>
        <mask id="vineScrollMask">
          <rect id="vineRevealRect" x="0" y="0" width="${w}" height="${h}" fill="#ffffff" />
        </mask>
      </defs>
      <g id="vineOrganicRoot" mask="url(#vineScrollMask)">
        <path class="vine-organic-halo" d="${topRib.dRibbon}" />
        <path class="vine-organic-halo vine-halo-soft" d="${botRib.dRibbon}" />
        <path class="vine-organic-body" fill="url(#vineBarkGrad)" d="${topRib.dRibbon}" />
        <path class="vine-organic-body" fill="url(#vineBarkGrad)" d="${botRib.dRibbon}" opacity="0.86" />
        <path class="vine-organic-rim" d="${topRib.dRim}" />
        <path class="vine-organic-rim vine-rim-soft" d="${botRib.dRim}" />
      </g>
    `;

    revealRect = document.getElementById("vineRevealRect");
    const root = document.getElementById("vineOrganicRoot");
    leafEls = [];

    function decorate(pts, seedStart, isTop) {
      const rng = makeRng(seedStart);
      for (let i = 4; i < pts.length - 4; i += 6) {
        const pt = pts[i], dirY = isTop ? 1 : -1;
        const g = document.createElementNS(ns, "g");
        g.setAttribute("class", "vine-leaf");
        g.dataset.frac = pt.u.toFixed(3);
        const side = i % 2 === 0 ? 1 : -1;
        g.setAttribute("transform", `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) rotate(${(dirY * (14 + rng() * 28)).toFixed(1)})`);
        g.appendChild(makeVeinedLeaf(ns, (isTop ? 0.96 : 0.78) * (0.75 + rng() * 0.4), side, i));
        if (rng() < 0.45) {
          const td = document.createElementNS(ns, "path");
          td.setAttribute("class", "vine-tendril");
          td.setAttribute("d", makeCoilTendril(dirY, 26 + rng() * 22, 1.5, seedStart + i));
          g.appendChild(td);
        }
        root.appendChild(g);
        leafEls.push(g);

        // Stippled moss/pollen specks along nodes
        for (let s = 0; s < 2; s++) {
          const sp = document.createElementNS(ns, "circle");
          sp.setAttribute("cx", (pt.x + (rng() - 0.5) * 20).toFixed(1));
          sp.setAttribute("cy", (pt.y + (rng() - 0.5) * 16).toFixed(1));
          sp.setAttribute("r", (1 + rng() * 1.5).toFixed(1));
          sp.setAttribute("fill", rng() < 0.4 ? "#ffe2a6" : (rng() < 0.5 ? "#ffccd8" : "#9fe28c"));
          sp.setAttribute("opacity", "0.68");
          root.appendChild(sp);
        }
      }
    }
    decorate(topPts, 5003, true);
    decorate(botPts, 7919, false);

    // Hang point-cloud blossoms off the upper horizontal vine across every panel
    wrap.innerHTML = "";
    podEls = [];
    HANG_SPECS.forEach((hSpec, idx) => {
      const pt = topPts[Math.min(topPts.length - 1, Math.round(hSpec.fracX * (topPts.length - 1)))];
      const pod = document.createElement("button");
      pod.type = "button";
      pod.className = "hanging-pod";
      pod.dataset.frac = hSpec.fracX.toFixed(3);
      pod.title = `Show ${hSpec.kind} in background`;
      pod.style.left = `${pt.x.toFixed(1)}px`;
      pod.style.top = `${pt.y.toFixed(1)}px`;
      pod.style.setProperty("--cord-len", `${20 + (idx % 3) * 16}px`);
      pod.style.setProperty("--sway-dur", `${5.2 + (idx % 4) * 0.85}s`);
      pod.style.setProperty("--pod-size", `${176 + (idx % 3) * 28}px`);

      const cord = document.createElement("div"); cord.className = "pod-stem-cord";
      const cvs = document.createElement("canvas"); cvs.className = "pod-canvas";
      drawMiniBouquet(cvs, hSpec.kind, idx * 13);
      pod.appendChild(cord); pod.appendChild(cvs);
      pod.addEventListener("click", () => {
        if (window.BloomApp.selectBgFlower) window.BloomApp.selectBgFlower(hSpec.kind);
      });
      wrap.appendChild(pod);
      podEls.push(pod);
    });

    updateVineProgress();
  }

  function updateVineProgress() {
    const vp = document.getElementById("hViewport");
    if (!revealRect || !vp) return;
    const maxScroll = Math.max(1, vp.scrollWidth - vp.clientWidth);
    const scrollFrac = vp.scrollLeft / maxScroll;
    const revealFrac = Math.min(1, Math.max(0.28, scrollFrac * 1.12 + 0.28));
    revealRect.setAttribute("width", `${Math.ceil(totalTrackW * revealFrac)}`);

    leafEls.forEach((el) => el.classList.toggle("grown", parseFloat(el.dataset.frac) <= revealFrac + 0.03));
    podEls.forEach((el) => el.classList.toggle("bloomed", parseFloat(el.dataset.frac) <= revealFrac + 0.06));
  }

  let rt = null;
  window.addEventListener("resize", () => { initStars(); initPetals(); clearTimeout(rt); rt = setTimeout(buildVine, 140); });
  initStars();
  initPetals();
  requestAnimationFrame(fxLoop);
  window.addEventListener("load", () => setTimeout(buildVine, 120));

  window.ScrapbookFX.rebuildVine = buildVine;
  window.ScrapbookFX.updateVine = updateVineProgress;
})();
