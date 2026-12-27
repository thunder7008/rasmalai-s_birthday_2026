// v9-passcode-intro: Clean white 6-digit passcode screen (red heart, dots, pink C/⌫)
// -> vibrant swirling rainbow floral wreath expanding to fill the screen
// -> twin floral curtains parting left & right to reveal the horizontal scrapbook!
(function () {
  window.BloomApp = window.BloomApp || {};

  // Set a specific 6-digit PIN (e.g. "121926"), or leave "" to accept ANY 6 digits
  const PASSCODE = "281204";

  const curtain = document.getElementById("envelopeCurtain");
  const ui = document.getElementById("passcodeUi");
  const dots = Array.from(document.querySelectorAll("#pcDots i"));
  const hint = document.getElementById("pcHint");
  const leftHalf = document.getElementById("curtainLeft");
  const rightHalf = document.getElementById("curtainRight");
  const leftCanvas = document.getElementById("curtainLeftCanvas");
  const rightCanvas = document.getElementById("curtainRightCanvas");
  const lCtx = leftCanvas.getContext("2d");
  const rCtx = rightCanvas.getContext("2d");

  let entered = "";
  let phase = "locked"; // locked | blooming | parting | done
  let W = 0, H = 0, DPR = 1;
  let flowers = [];
  let bloomStart = 0;
  let rafId = null;

  // Vibrant rainbow floral palette matching the reel (red, pink, coral, orange, yellow, blue, purple, cream, emerald)
  const PALETTES = [
    { o: "#c81e30", m: "#ec4352", i: "#ff9aa2", c: "#6b0e18" }, // red rose
    { o: "#d95284", m: "#f48bb0", i: "#ffd1e3", c: "#f7c95c" }, // pink peony
    { o: "#e66a2c", m: "#ff9652", i: "#ffd0a6", c: "#7c2d08" }, // orange marigold
    { o: "#dfad1e", m: "#f7d44e", i: "#fff3ad", c: "#9a6408" }, // sunny yellow
    { o: "#3886c9", m: "#6eb6ef", i: "#c6e5ff", c: "#f7dc7e" }, // sky blue
    { o: "#7b52b8", m: "#ac86e0", i: "#e2d0ff", c: "#f7d45c" }, // lavender violet
    { o: "#368c54", m: "#68b878", i: "#b4e8ba", c: "#215a34" }, // lush green
    { o: "#dcd6ce", m: "#f4f1ec", i: "#ffffff", c: "#e6be5e" }, // cream white
    { o: "#d44260", m: "#f26b7a", i: "#ffc0c6", c: "#f9d66e" }  // coral carnation
  ];

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    [leftCanvas, rightCanvas].forEach((c) => {
      c.width = Math.floor(W * DPR);
      c.height = Math.floor(H * DPR);
      c.style.width = W + "px";
      c.style.height = H + "px";
    });
    lCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
    rCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function buildFlowers() {
    flowers = [];
    const cx = W * 0.5, cy = H * 0.5;
    const minDim = Math.min(W, H);
    const maxR = Math.hypot(W * 0.55, H * 0.55);

    // 1. Tight colorful swirling wreath right behind the keypad
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const dist = minDim * (0.04 + (i / 42) * 0.14);
      flowers.push({
        x: cx + Math.cos(a) * dist,
        y: cy + Math.sin(a) * dist,
        r: minDim * (0.05 + Math.random() * 0.032),
        delay: (i / 42) * 0.55,
        dur: 0.65,
        rot: Math.random() * Math.PI * 2,
        pal: PALETTES[i % PALETTES.length],
        type: i % 3 === 0 ? "rose" : (i % 3 === 1 ? "peony" : "camellia")
      });
    }

    // 2. Dense spiral wave expanding outward to completely fill the screen
    const rings = 9;
    for (let ri = 0; ri < rings; ri++) {
      const rf = (ri + 1) / rings;
      const rad = minDim * 0.16 + rf * (maxR - minDim * 0.1);
      const count = Math.round(14 + rf * 34);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + ri * 0.37 + (Math.random() - 0.5) * 0.18;
        const jr = rad + (Math.random() - 0.5) * minDim * 0.08;
        flowers.push({
          x: cx + Math.cos(a) * jr,
          y: cy + Math.sin(a) * jr,
          r: minDim * (0.068 + Math.random() * 0.044),
          delay: 0.35 + rf * 1.65 + (Math.random() * 0.28),
          dur: 0.68,
          rot: Math.random() * Math.PI * 2,
          pal: PALETTES[(i + ri * 3) % PALETTES.length],
          type: (i + ri) % 3 === 0 ? "peony" : ((i + ri) % 3 === 1 ? "rose" : "camellia")
        });
      }
    }

    // 3. Extra center-filling blooms so no white gap shows when curtains begin parting
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * minDim * 0.24;
      flowers.push({
        x: cx + Math.cos(a) * d,
        y: cy + Math.sin(a) * d,
        r: minDim * (0.075 + Math.random() * 0.036),
        delay: 1.05 + Math.random() * 0.65,
        dur: 0.55,
        rot: Math.random() * Math.PI * 2,
        pal: PALETTES[i % PALETTES.length],
        type: i % 2 === 0 ? "rose" : "peony"
      });
    }

    flowers.sort((a, b) => a.delay - b.delay);
  }

  function easeOutBack(x) {
    const c1 = 1.25, c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  function drawPetals(ctx, n, len, wid, off, col) {
    ctx.fillStyle = col;
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.rotate(off + (i / n) * Math.PI * 2);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(wid, -len * 0.3, wid * 0.9, -len * 0.94, 0, -len);
      ctx.bezierCurveTo(-wid * 0.9, -len * 0.94, -wid, -len * 0.3, 0, 0);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawFlower(ctx, f, sc) {
    if (sc <= 0.01) return;
    const r = f.r * sc;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.rot + (1 - Math.min(1, sc)) * 0.4);
    ctx.fillStyle = "rgba(0,0,0,0.14)";
    ctx.beginPath(); ctx.arc(0, r * 0.08, r * 0.9, 0, Math.PI * 2); ctx.fill();

    if (f.type === "rose") {
      drawPetals(ctx, 6, r, r * 0.62, 0, f.pal.o);
      drawPetals(ctx, 5, r * 0.76, r * 0.52, 0.5, f.pal.m);
      drawPetals(ctx, 5, r * 0.52, r * 0.38, 1.0, f.pal.i);
      ctx.fillStyle = f.pal.o;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2); ctx.fill();
    } else if (f.type === "peony") {
      drawPetals(ctx, 10, r, r * 0.38, 0, f.pal.o);
      drawPetals(ctx, 9, r * 0.78, r * 0.34, 0.35, f.pal.m);
      drawPetals(ctx, 7, r * 0.52, r * 0.28, 0.18, f.pal.i);
      ctx.fillStyle = f.pal.c;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.13, 0, Math.PI * 2); ctx.fill();
    } else {
      drawPetals(ctx, 7, r, r * 0.54, 0, f.pal.o);
      drawPetals(ctx, 7, r * 0.74, r * 0.44, 0.45, f.pal.m);
      drawPetals(ctx, 6, r * 0.48, r * 0.32, 0.22, f.pal.i);
      ctx.fillStyle = f.pal.c;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function renderFrame(now) {
    if (phase === "locked" || phase === "done") { rafId = null; return; }
    const elapsed = (now - bloomStart) / 1000;

    lCtx.clearRect(0, 0, W, H);
    rCtx.clearRect(0, 0, W, H);

    // Draw identical blooming floral wall onto both clipped left/right curtain canvases
    for (let i = 0; i < flowers.length; i++) {
      const f = flowers[i];
      if (elapsed < f.delay) continue;
      const sc = easeOutBack(Math.min(1, (elapsed - f.delay) / f.dur));
      drawFlower(lCtx, f, sc);
      drawFlower(rCtx, f, sc);
    }

    if (phase === "blooming" && elapsed > 2.85) {
      phase = "parting";
      curtain.classList.add("curtains-open");
      if (window.BloomApp.onIntroReveal) window.BloomApp.onIntroReveal();
      setTimeout(() => {
        phase = "done";
        curtain.classList.add("dismissed");
        rafId = null;
      }, 1350);
      return;
    }

    rafId = requestAnimationFrame(renderFrame);
  }

  function triggerUnlock() {
    if (phase !== "locked") return;
    if (window.BloomApp.ensureMusic) window.BloomApp.ensureMusic();
    phase = "blooming";
    bloomStart = performance.now();
    ui.classList.add("fading");
    resize();
    buildFlowers();
    if (!rafId) rafId = requestAnimationFrame(renderFrame);
  }

  function updateDots() {
    dots.forEach((d, i) => d.classList.toggle("filled", i < entered.length));
  }

  function handleKey(key) {
    if (phase !== "locked") return;
    if (key === "C") {
      entered = "";
      updateDots();
      return;
    }
    if (key === "DEL") {
      entered = entered.slice(0, -1);
      updateDots();
      return;
    }
    if (/^\d$/.test(key) && entered.length < 6) {
      entered += key;
      updateDots();
      if (entered.length === 6) {
        if (!PASSCODE || entered === PASSCODE) {
          setTimeout(triggerUnlock, 240);
        } else {
          hint.textContent = "Try again ♥";
          document.getElementById("pcDots").classList.add("shake");
          setTimeout(() => {
            entered = "";
            updateDots();
            document.getElementById("pcDots").classList.remove("shake");
          }, 520);
        }
      }
    }
  }

  document.getElementById("pcKeypad").addEventListener("click", (e) => {
    const btn = e.target.closest(".pc-key");
    if (btn) handleKey(btn.dataset.key);
  });

  window.addEventListener("keydown", (e) => {
    if (phase !== "locked") return;
    if (/^\d$/.test(e.key)) handleKey(e.key);
    else if (e.key === "Backspace") handleKey("DEL");
    else if (e.key === "Escape") handleKey("C");
  });

  function dismissInstant() {
    phase = "done";
    curtain.classList.add("dismissed");
    if (window.BloomApp.onIntroReveal) window.BloomApp.onIntroReveal();
  }

  function reopen() {
    entered = "";
    updateDots();
    phase = "locked";
    hint.textContent = PASSCODE ? "Enter the 6-digit passcode" : "Enter any 6 digits to open";
    ui.classList.remove("fading");
    curtain.classList.remove("dismissed", "curtains-open");
    lCtx.clearRect(0, 0, W, H);
    rCtx.clearRect(0, 0, W, H);
  }

  window.addEventListener("resize", resize);
  resize();
  if (PASSCODE) hint.textContent = "Enter the 6-digit passcode";

  window.BloomApp.intro = { dismissInstant, reopen };
  // Also expose alias so existing references remain safe
  window.BloomApp.envelope = { startBloom: triggerUnlock, dismiss: dismissInstant, reopen };
})();
