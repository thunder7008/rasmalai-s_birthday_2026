// Full-screen enlarged looping point-cloud bouquet backdrop (v3-horizontal-fullbloom)
(function () {
  window.BloomApp = window.BloomApp || {};

  const canvas = document.getElementById("studioCanvas");
  const ctx = canvas.getContext("2d");

  let W = 0, H = 0, DPR = 1;
  let active = true;
  let paused = false;
  let rafId = null;

  let yaw = 0, pitch = 0.06;
  let currentKey = "lily";
  let pendingKey = null;
  let phase = "grow"; // grow | hold | collapse
  let phaseTime = 0;
  let autoHoldTimer = 0;
  let autoLoop = true;
  let lastFrame = performance.now();
  let onHandOffLycoris = null;

  const ORDER = ["lily", "rose", "spider-lily", "sunflower", "lavender", "hydrangea", "mixed"];

  let points = [], sparkles = [];
  let seed = 1337;
  const srand = (s) => { seed = s >>> 0; };
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const smooth = (t) => t * t * (3 - 2 * t);
  const lerpColor = (c1, c2, t) => [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t))
  ];

  function addPt(x, y, z, col, sz, kind, order, head) {
    const j = (rand() - 0.5) * 0.012;
    const h = head || { x: 0, y: -1.1, z: 0 };
    points.push({
      x: x + j, y: y + j, z: z + j, hx: h.x, hy: h.y, hz: h.z,
      r: clamp(col[0], 0, 255), g: clamp(col[1], 0, 255), b: clamp(col[2], 0, 255),
      sz, kind, order: clamp(order, 0, 1), tw: rand() * Math.PI * 2
    });
  }

  function rotVec(x, y, z, rx, ry, rz) {
    const y1 = y * Math.cos(rx) - z * Math.sin(rx);
    const z1 = y * Math.sin(rx) + z * Math.cos(rx);
    const x2 = x * Math.cos(ry) + z1 * Math.sin(ry);
    const z2 = -x * Math.sin(ry) + z1 * Math.cos(ry);
    return { x: x2 * Math.cos(rz) - y1 * Math.sin(rz), y: x2 * Math.sin(rz) + y1 * Math.cos(rz), z: z2 };
  }

  function addStem(bx, by, bz, hx, hy, hz, thick, count, colDark, colLight) {
    const cx = lerp(bx, hx, 0.42) + (rand() - 0.5) * 0.14;
    const cy = lerp(by, hy, 0.55);
    const cz = lerp(bz, hz, 0.42) + (rand() - 0.5) * 0.14;
    for (let i = 0; i < count; i++) {
      const t = i / count, it = 1 - t;
      const x = it * it * bx + 2 * it * t * cx + t * t * hx;
      const y = it * it * by + 2 * it * t * cy + t * t * hy;
      const z = it * it * bz + 2 * it * t * cz + t * t * hz;
      const a = rand() * Math.PI * 2, rad = thick * (0.25 + rand() * 0.85);
      addPt(x + Math.cos(a) * rad, y, z + Math.sin(a) * rad, lerpColor(colDark, colLight, t * 0.7 + rand() * 0.3), 1.65 + rand() * 0.85, 0, t, { x: bx, y: by, z: bz });
    }
  }

  function addLeaf(bx, by, bz, len, angleY, spread, width, count) {
    for (let i = 0; i < count; i++) {
      const u = rand(), v = (rand() - 0.5) * 2;
      const w = width * Math.sin(Math.pow(u, 0.75) * Math.PI);
      const arch = Math.pow(u, 1.7) * spread;
      const p = rotVec(v * w, u * len - arch * 0.25, arch, 0.15, angleY, 0);
      addPt(bx + p.x, by + p.y, bz + p.z, lerpColor([46, 110, 42], [132, 206, 92], 0.25 + 0.55 * u + 0.2 * (1 - Math.abs(v))), 1.5 + rand() * 0.8, 0, u * 0.92, { x: bx, y: by, z: bz });
    }
  }

  function addLilyHead(hx, hy, hz, scale, rx, ry, rz, cCenter, cMid, cTip, cSpeck, density) {
    const h = { x: hx, y: hy, z: hz };
    for (let p = 0; p < 6; p++) {
      const baseA = (p / 6) * Math.PI * 2, layer = p % 2 === 0 ? 0 : 0.16;
      for (let i = 0; i < density; i++) {
        const u = Math.pow(rand(), 0.72), v = (rand() - 0.5) * 2;
        const lx = v * Math.sin(Math.pow(u, 0.7) * Math.PI) * 0.34 * scale;
        const ly = (u * 0.96 - Math.pow(u, 2.3) * 0.18) * scale;
        const lz = (-Math.pow(u, 1.5) * 0.34 + Math.pow(Math.abs(v), 1.6) * 0.08 + layer * 0.4) * scale;
        const pr = rotVec(lx, ly, lz, 0.85, 0, baseA);
        const pw = rotVec(pr.x, pr.y, pr.z, rx, ry, rz);
        let col = u < 0.28 ? lerpColor(cCenter, cMid, u / 0.28) : u < 0.75 ? lerpColor(cMid, cTip, (u - 0.28) / 0.47) : lerpColor(cTip, [255, 245, 240], (u - 0.75) * 0.65);
        if (u < 0.48 && Math.abs(v) < 0.62 && rand() < 0.12) col = cSpeck;
        if (Math.abs(v) < 0.08 && u < 0.82) col = lerpColor(col, [255, 255, 245], 0.35);
        addPt(hx + pw.x, hy + pw.y, hz + pw.z, col, 1.55 + rand() * 0.95, 1, 0.2 + u * 0.8, h);
      }
    }
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2 + 0.25;
      for (let i = 0; i < 16; i++) {
        const t = i / 15, r = (0.04 + t * 0.22) * scale, z = (t * 0.42 - t * t * 0.08) * scale;
        const pw = rotVec(Math.cos(a) * r, Math.sin(a) * r, z, rx, ry, rz);
        addPt(hx + pw.x, hy + pw.y, hz + pw.z, t > 0.82 ? [115, 38, 22] : lerpColor([228, 232, 130], [255, 200, 120], t), t > 0.82 ? 2.8 : 1.45, 2, 0.5 + t * 0.5, h);
      }
    }
    for (let i = 0; i < 32; i++) {
      const a = rand() * Math.PI * 2, u = rand(), r = Math.sin(u * Math.PI) * 0.09 * scale;
      addPt(hx + Math.cos(a) * r, hy + (u - 0.5) * 0.22 * scale, hz + Math.sin(a) * r, cSpeck, 1.9, 3, u, h);
    }
  }

  function addRoseHead(hx, hy, hz, scale, rx, ry, rz, cDark, cMid, cRim, density) {
    const h = { x: hx, y: hy, z: hz }, ga = 2.3999632;
    for (let i = 0; i < density; i++) {
      const t = i / density, ring = Math.sqrt(t), theta = i * ga;
      const pwv = 0.5 + 0.5 * Math.sin(theta * 5 + ring * 5.2);
      const r = (0.04 + ring * 0.44 + pwv * 0.08 * ring) * scale;
      const pw = rotVec(Math.cos(theta) * r, (Math.pow(ring, 1.2) * 0.28 - pwv * 0.08 * ring) * scale, Math.sin(theta) * r, rx, ry, rz);
      let col = ring < 0.35 ? lerpColor(cDark, cMid, ring / 0.35) : lerpColor(cMid, cRim, Math.pow((ring - 0.35) / 0.65, 1.25) * (0.45 + pwv * 0.55));
      if (pwv > 0.88 && ring > 0.42) col = lerpColor(col, [255, 240, 244], 0.65);
      addPt(hx + pw.x, hy + pw.y, hz + pw.z, col, 1.55 + rand() * 1.0, 1, ring, h);
    }
  }

  function addSunflowerHead(hx, hy, hz, scale, rx, ry, rz) {
    const h = { x: hx, y: hy, z: hz }, ga = 2.3999632;
    for (let i = 0; i < 360; i++) {
      const t = i / 360, r = Math.sqrt(t) * 0.26 * scale, a = i * ga;
      const pw = rotVec(Math.cos(a) * r, Math.sin(a) * r, (1 - t) * 0.09 * scale, rx, ry, rz);
      addPt(hx + pw.x, hy + pw.y, hz + pw.z, lerpColor([72, 34, 12], [186, 98, 22], Math.pow(t, 0.85)), 1.65 + rand() * 0.85, 2, t * 0.6, h);
    }
    for (let layer = 0; layer < 2; layer++) {
      for (let p = 0; p < 20; p++) {
        const a = (p / 20) * Math.PI * 2 + layer * 0.16;
        for (let i = 0; i < 34; i++) {
          const u = rand(), v = (rand() - 0.5) * 2, w = Math.sin(Math.pow(u, 0.65) * Math.PI) * 0.085 * scale, r = (0.23 + u * 0.36) * scale;
          const pw = rotVec(Math.cos(a) * r - Math.sin(a) * v * w, Math.sin(a) * r + Math.cos(a) * v * w, (-u * 0.06 - layer * 0.04) * scale, rx, ry, rz);
          addPt(hx + pw.x, hy + pw.y, hz + pw.z, lerpColor([228, 126, 16], [255, 224, 52], Math.pow(u, 0.7) * 0.85 + rand() * 0.15), 1.6 + rand() * 0.9, 1, 0.25 + u * 0.75, h);
        }
      }
    }
  }

  function addHydrangeaHead(hx, hy, hz, radius, cDark, cMid, cLight, florets) {
    const h = { x: hx, y: hy, z: hz }, ga = 2.3999632;
    for (let f = 0; f < florets; f++) {
      const y = 1 - (f / (florets - 1)) * 2, rr = Math.sqrt(Math.max(0, 1 - y * y)), th = f * ga;
      const fx = hx + Math.cos(th) * rr * radius * (0.85 + rand() * 0.22);
      const fy = hy + y * radius * 0.82 * (0.85 + rand() * 0.22);
      const fz = hz + Math.sin(th) * rr * radius * (0.85 + rand() * 0.22);
      const fRot = rand() * Math.PI * 2, cb = lerpColor(cDark, cLight, (y + 1) * 0.42 + rand() * 0.15);
      for (let p = 0; p < 4; p++) {
        const pa = fRot + (p / 4) * Math.PI * 2;
        for (let i = 0; i < 6; i++) {
          const u = 0.2 + rand() * 0.8, v = (rand() - 0.5) * 0.45;
          addPt(fx + (Math.cos(pa) * u - Math.sin(pa) * v) * 0.11, fy + (Math.sin(pa) * u + Math.cos(pa) * v) * 0.11, fz + (rand() - 0.5) * 0.05, lerpColor(cMid, cb, u), 1.8 + rand() * 0.85, 1, rand() * 0.9, h);
        }
      }
      addPt(fx, fy, fz, [255, 248, 224], 2.2, 2, 0.75, h);
    }
  }

  function addLavenderSpike(bx, by, bz, hx, hy, hz, scale) {
    addStem(bx, by, bz, hx, hy, hz, 0.018, 86, [48, 96, 46], [108, 166, 86]);
    const h = { x: hx, y: hy, z: hz };
    for (let w = 0; w < 9; w++) {
      const t = w / 8, wy = hy - 0.48 * scale + t * 0.76 * scale, wr = (0.11 - t * 0.04) * scale, buds = 9 - Math.floor(t * 3);
      for (let b = 0; b < buds; b++) {
        const a = (b / buds) * Math.PI * 2 + w * 0.7, cx = hx + Math.cos(a) * wr, cz = hz + Math.sin(a) * wr;
        for (let i = 0; i < 11; i++) {
          addPt(cx + (rand() - 0.5) * 0.05, wy + (rand() - 0.5) * 0.09, cz + (rand() - 0.5) * 0.05, lerpColor([112, 68, 178], [216, 178, 255], rand() * 0.8 + t * 0.25), 1.7 + rand() * 1.1, 1, 0.25 + t * 0.72, h);
        }
      }
    }
  }

  function addSpiderLilyHead(hx, hy, hz, scale, density) {
    const h = { x: hx, y: hy, z: hz };
    for (let p = 0; p < 12; p++) {
      const a = (p / 12) * Math.PI * 2, lift = p % 2 === 0 ? 0.14 : -0.05;
      for (let i = 0; i < density; i++) {
        const t = i / (density - 1), r = Math.sin(t * Math.PI * 0.95) * 0.48 * scale + t * 0.16 * scale;
        const y = (lift * 0.35 + Math.sin(t * Math.PI * 1.15) * 0.14 - t * t * 0.16) * scale, ruf = Math.sin(t * 22 + p) * 0.028 * scale;
        addPt(hx + Math.cos(a) * r - Math.sin(a) * ruf, hy + y, hz + Math.sin(a) * r + Math.cos(a) * ruf, lerpColor([255, 190, 48], [248, 28, 24], Math.pow(t, 0.55)), 1.55 + rand() * 0.8, 1, t, h);
      }
    }
    for (let s = 0; s < 14; s++) {
      const a = (s / 14) * Math.PI * 2 + 0.15, hLen = (0.72 + rand() * 0.34) * scale, spread = (0.36 + rand() * 0.25) * scale;
      for (let i = 0; i < 24; i++) {
        const t = i / 23, r = Math.pow(t, 0.72) * spread, tip = t > 0.93;
        addPt(hx + Math.cos(a) * r, hy + Math.pow(t, 0.85) * hLen, hz + Math.sin(a) * r, tip ? [255, 218, 92] : lerpColor([255, 92, 32], [245, 22, 22], t), tip ? 3.2 : 1.4, 2, 0.35 + t * 0.65, h);
      }
    }
  }

  function buildBouquet(key) {
    points = []; sparkles = [];
    srand(key.length * 9137 + key.charCodeAt(0) * 131);
    const base = { x: 0, y: -1.18, z: 0 };

    if (key === "lily") {
      [
        { x: -0.28, y: 0.72, z: -0.10, s: 0.68, rx: 0.18, ry: 0.25, rz: 0.1, c1: [255, 210, 110], c2: [255, 115, 62], c3: [232, 70, 50], cs: [120, 28, 18] },
        { x: 0.32,  y: 0.74, z: -0.14, s: 0.74, rx: 0.12, ry: -0.32, rz: -0.15, c1: [255, 185, 86], c2: [222, 28, 42], c3: [158, 12, 24], cs: [92, 8, 14] },
        { x: 0.56,  y: 0.38, z: -0.32, s: 0.58, rx: 0.22, ry: -0.58, rz: -0.25, c1: [255, 200, 128], c2: [228, 72, 42], c3: [172, 34, 24], cs: [92, 18, 12] },
        { x: -0.52, y: 0.18, z: 0.14,  s: 0.70, rx: 0.20, ry: 0.42, rz: 0.18, c1: [255, 226, 206], c2: [235, 62, 152], c3: [192, 36, 118], cs: [98, 14, 52] },
        { x: 0.04,  y: 0.24, z: 0.28,  s: 0.78, rx: 0.08, ry: 0.02, rz: 0.04, c1: [255, 214, 175], c2: [248, 114, 112], c3: [232, 88, 96], cs: [120, 26, 28] },
        { x: 0.54,  y: -0.02, z: 0.18, s: 0.68, rx: 0.14, ry: -0.45, rz: -0.18, c1: [246, 224, 178], c2: [250, 218, 222], c3: [255, 248, 248], cs: [148, 86, 86] },
        { x: -0.42, y: -0.32, z: 0.22, s: 0.62, rx: 0.26, ry: 0.36, rz: 0.22, c1: [255, 244, 145], c2: [252, 216, 48], c3: [224, 168, 22], cs: [122, 72, 12] },
        { x: 0.08,  y: -0.36, z: 0.28, s: 0.58, rx: 0.32, ry: -0.08, rz: 0.02, c1: [255, 228, 198], c2: [246, 176, 166], c3: [248, 206, 202], cs: [130, 58, 52] },
        { x: 0.46,  y: -0.42, z: 0.14, s: 0.54, rx: 0.38, ry: -0.48, rz: -0.28, c1: [215, 115, 92], c2: [148, 16, 28], c3: [104, 10, 18], cs: [62, 6, 12] }
      ].forEach((sp) => {
        addStem(base.x + (rand() - 0.5) * 0.14, base.y, 0, sp.x, sp.y - 0.12, sp.z - 0.05, 0.022, 110, [48, 112, 42], [142, 214, 96]);
        addLilyHead(sp.x, sp.y, sp.z, sp.s, sp.rx, sp.ry, sp.rz, sp.c1, sp.c2, sp.c3, sp.cs, 150);
      });
      for (let i = 0; i < 16; i++) addLeaf((rand() - 0.5) * 0.18, base.y + 0.06, 0, 0.72 + rand() * 0.7, (i / 16) * Math.PI * 2, 0.35, 0.085, 80);
    } else if (key === "rose") {
      [
        { x: 0, y: 0.44, z: 0.15, s: 0.96, rx: 0.32, ry: 0, rz: 0 },
        { x: -0.48, y: 0.18, z: 0.02, s: 0.82, rx: 0.38, ry: 0.4, rz: 0.32 },
        { x: 0.48, y: 0.16, z: 0.04, s: 0.82, rx: 0.4, ry: -0.4, rz: -0.32 },
        { x: -0.24, y: -0.14, z: 0.24, s: 0.78, rx: 0.52, ry: 0.2, rz: 0.15 },
        { x: 0.26, y: -0.12, z: 0.22, s: 0.76, rx: 0.52, ry: -0.2, rz: -0.15 }
      ].forEach((sp) => {
        addStem(base.x + (rand() - 0.5) * 0.12, base.y, 0, sp.x, sp.y - 0.18, sp.z, 0.025, 120, [32, 92, 34], [96, 174, 78]);
        addRoseHead(sp.x, sp.y, sp.z, sp.s, sp.rx, sp.ry, sp.rz, [110, 8, 22], [220, 26, 52], [255, 198, 212], 1200);
      });
      for (let i = 0; i < 14; i++) addLeaf(0, base.y + 0.15, 0, 0.78 + rand() * 0.5, (i / 14) * Math.PI * 2, 0.42, 0.12, 85);
    } else if (key === "spider-lily") {
      [
        { x: 0, y: 0.58, z: 0.08, s: 0.92 }, { x: -0.46, y: 0.26, z: -0.08, s: 0.76 },
        { x: 0.48, y: 0.22, z: -0.1, s: 0.78 }, { x: -0.24, y: -0.06, z: 0.22, s: 0.72 },
        { x: 0.24, y: -0.02, z: 0.22, s: 0.7 }, { x: 0, y: 0.12, z: -0.28, s: 0.72 }
      ].forEach((sp) => {
        addStem(base.x + (rand() - 0.5) * 0.1, base.y, 0, sp.x, sp.y - 0.06, sp.z, 0.02, 125, [34, 96, 36], [110, 186, 72]);
        addSpiderLilyHead(sp.x, sp.y, sp.z, sp.s, 42);
      });
      for (let i = 0; i < 10; i++) addLeaf(0, base.y + 0.08, 0, 0.7 + rand() * 0.35, (i / 10) * Math.PI * 2, 0.3, 0.075, 60);
    } else if (key === "sunflower") {
      [
        { x: -0.36, y: 0.48, z: -0.04, s: 0.96, rx: 0.1, ry: 0.22, rz: 0.12 },
        { x: 0.36, y: 0.28, z: 0.08, s: 1.02, rx: 0.08, ry: -0.18, rz: -0.08 },
        { x: -0.14, y: -0.12, z: 0.22, s: 0.9, rx: 0.2, ry: 0.12, rz: 0.08 }
      ].forEach((sp) => {
        addStem(base.x, base.y, 0, sp.x, sp.y - 0.1, sp.z - 0.08, 0.032, 140, [42, 98, 36], [118, 188, 72]);
        addSunflowerHead(sp.x, sp.y, sp.z, sp.s, sp.rx, sp.ry, sp.rz);
      });
      for (let i = 0; i < 12; i++) addLeaf(0, base.y + 0.15, 0, 0.85 + rand() * 0.45, (i / 12) * Math.PI * 2, 0.55, 0.19, 110);
    } else if (key === "lavender") {
      for (let i = 0; i < 15; i++) {
        const a = (i / 15) * Math.PI * 2, ring = i < 4 ? 0.12 : i < 10 ? 0.36 : 0.56;
        addLavenderSpike(base.x + Math.cos(a) * ring * 0.16, base.y, Math.sin(a) * ring * 0.1, Math.cos(a) * ring, 0.28 + (1 - ring) * 0.52 + rand() * 0.14, Math.sin(a) * ring * 0.65, 0.86 + rand() * 0.28);
      }
      for (let i = 0; i < 14; i++) addLeaf(0, base.y + 0.06, 0, 0.68 + rand() * 0.4, (i / 14) * Math.PI * 2, 0.32, 0.055, 60);
    } else if (key === "hydrangea") {
      [
        { x: -0.36, y: 0.34, z: 0.06, r: 0.48, d: [188, 52, 134], m: [242, 112, 184], l: [255, 198, 228] },
        { x: 0.38, y: 0.24, z: -0.02, r: 0.50, d: [162, 42, 132], m: [224, 98, 178], l: [255, 186, 232] },
        { x: -0.02, y: -0.08, z: 0.22, r: 0.48, d: [52, 132, 224], m: [108, 186, 250], l: [198, 234, 255] }
      ].forEach((sp) => {
        addStem(base.x, base.y, 0, sp.x, sp.y - 0.25, sp.z, 0.028, 135, [34, 98, 36], [110, 184, 78]);
        addHydrangeaHead(sp.x, sp.y, sp.z, sp.r, sp.d, sp.m, sp.l, 70);
      });
      for (let i = 0; i < 14; i++) addLeaf(0, base.y + 0.16, 0, 0.72 + rand() * 0.42, (i / 14) * Math.PI * 2, 0.52, 0.2, 100);
    } else {
      addStem(base.x, base.y, 0, 0.34, 0.52, -0.08, 0.03, 120, [40, 100, 34], [114, 186, 72]);
      addSunflowerHead(0.34, 0.56, -0.06, 0.88, 0.08, -0.22, -0.1);
      addStem(base.x, base.y, 0, 0.44, 0.02, 0.16, 0.026, 115, [34, 96, 36], [106, 182, 76]);
      addHydrangeaHead(0.44, 0.06, 0.18, 0.42, [48, 132, 224], [106, 188, 250], [202, 238, 255], 56);
      addStem(base.x, base.y, 0, -0.36, 0.48, -0.06, 0.022, 115, [36, 98, 38], [112, 186, 76]);
      addSpiderLilyHead(-0.36, 0.52, -0.06, 0.72, 32);
      addStem(base.x, base.y, 0, -0.04, 0.12, 0.26, 0.024, 110, [42, 108, 42], [128, 200, 88]);
      addLilyHead(-0.04, 0.16, 0.28, 0.68, 0.12, 0.05, 0.08, [238, 242, 152], [238, 42, 108], [255, 132, 172], [108, 18, 44], 140);
      addStem(base.x, base.y, 0, -0.42, -0.18, 0.22, 0.024, 105, [34, 96, 34], [102, 178, 72]);
      addRoseHead(-0.42, -0.14, 0.24, 0.76, 0.52, 0.32, 0.22, [118, 8, 22], [224, 28, 56], [255, 198, 214], 900);
      addStem(base.x, base.y, 0, 0.14, -0.26, 0.28, 0.024, 105, [34, 96, 34], [102, 178, 72]);
      addRoseHead(0.14, -0.22, 0.30, 0.72, 0.52, -0.15, -0.1, [162, 42, 82], [236, 98, 146], [255, 222, 232], 860);
      for (let i = 0; i < 16; i++) addLeaf(0, base.y + 0.1, 0, 0.76 + rand() * 0.55, (i / 16) * Math.PI * 2, 0.44, 0.12, 75);
    }

    for (let i = 0; i < 110; i++) {
      sparkles.push({
        x: (rand() - 0.5) * 3.6, y: (rand() - 0.5) * 2.4, z: (rand() - 0.5) * 1.4,
        tw: rand() * Math.PI * 2, sp: 1.4 + rand() * 2.2, sz: 1.2 + rand() * 2.2,
        col: rand() < 0.72 ? [255, 255, 255] : [255, 220, 185]
      });
    }
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function setBouquet(key, instant) {
    if (!ORDER.includes(key)) return;
    if (instant) {
      currentKey = key; pendingKey = null; buildBouquet(key); phase = "grow"; phaseTime = 0; autoHoldTimer = 0; return;
    }
    pendingKey = key; phase = "collapse"; phaseTime = 0; autoHoldTimer = 0;
  }

  function replay() { phase = "grow"; phaseTime = 0; autoHoldTimer = 0; }
  function setAutoLoop(on) { autoLoop = on; autoHoldTimer = 0; }
  function setHandOff(fn) { onHandOffLycoris = fn; }

  function render(now) {
    if (!active) { rafId = null; return; }
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    if (!paused) {
      phaseTime += dt;
      if (phase === "grow" && phaseTime >= 2.85) { phase = "hold"; phaseTime = 2.85; }
      else if (phase === "hold" && autoLoop) {
        autoHoldTimer += dt;
        if (autoHoldTimer > 3.1) {
          const idx = ORDER.indexOf(currentKey);
          if (idx === ORDER.length - 1 && onHandOffLycoris) {
            autoHoldTimer = 0;
            onHandOffLycoris();
          } else {
            const nextKey = ORDER[(idx + 1) % ORDER.length];
            if (window.BloomApp.onBgBouquetChange) window.BloomApp.onBgBouquetChange(nextKey);
            setBouquet(nextKey);
          }
        }
      } else if (phase === "collapse" && phaseTime >= 0.65) {
        if (pendingKey) { currentKey = pendingKey; pendingKey = null; buildBouquet(currentKey); }
        phase = "grow"; phaseTime = 0; autoHoldTimer = 0;
      }
    }

    const totalYaw = yaw + Math.sin(now * 0.0005) * 0.18;
    let growth = 1, collapseScale = 1;
    if (phase === "grow") growth = clamp(phaseTime / 2.75, 0, 1);
    else if (phase === "collapse") { const c = smooth(clamp(phaseTime / 0.65, 0, 1)); collapseScale = 1 - c; growth = 1 - c * 0.85; }

    const stemP = smooth(clamp(growth / 0.36, 0, 1));
    const budP = smooth(clamp((growth - 0.24) / 0.24, 0, 1));
    const bloomP = smooth(clamp((growth - 0.38) / 0.48, 0, 1));
    const sparkleP = smooth(clamp((growth - 0.7) / 0.3, 0, 1));

    ctx.clearRect(0, 0, W, H);
    // Enlarged full-screen scale so the flowers fill the background generously!
    const scale = Math.max(Math.min(W, H) * 0.56, Math.min(W, H * 1.15) * 0.42);
    const cx = W * 0.5, cy = H * 0.58, fov = 3.2;
    const cY = Math.cos(totalYaw), sY = Math.sin(totalYaw);
    const cP = Math.cos(pitch), sP = Math.sin(pitch);
    const wind = Math.sin(now * 0.0014) * 0.028;

    if (sparkleP > 0.01 && collapseScale > 0.2) {
      const spA = sparkleP * collapseScale;
      for (let i = 0; i < sparkles.length; i++) {
        const sp = sparkles[i], tw = 0.3 + 0.7 * Math.abs(Math.sin(now * 0.0016 * sp.sp + sp.tw));
        const px = sp.x * cY + sp.z * sY, pz = -sp.x * sY + sp.z * cY;
        const py = sp.y * cP - pz * sP, zf = pz * cP + sp.y * sP + 3.2;
        if (zf < 0.4) continue;
        const pS = fov / zf, sx = cx + px * scale * pS, sy = cy - py * scale * pS, sz = sp.sz * tw;
        ctx.fillStyle = `rgba(${sp.col[0]},${sp.col[1]},${sp.col[2]},${(tw * spA * 0.9).toFixed(2)})`;
        ctx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz);
      }
    }

    const baseY = -1.18;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      let x = p.x, y = p.y, z = p.z, alpha = 1;
      if (p.kind === 0) {
        if (p.order > stemP + 0.05) continue;
        alpha = clamp((stemP - p.order + 0.06) / 0.14, 0, 1);
      } else if (p.kind === 3) {
        if (budP <= 0.02 || bloomP > 0.72) continue;
        alpha = budP * (1 - bloomP * 0.85);
      } else {
        if (bloomP <= 0.01) continue;
        const open = smooth(clamp((bloomP - p.order * 0.28) / 0.72, 0, 1));
        x = lerp(p.hx, p.x, 0.08 + open * 0.92);
        y = lerp(p.hy - 0.06, p.y, 0.08 + open * 0.92);
        z = lerp(p.hz, p.z, 0.08 + open * 0.92);
        alpha = clamp(open * 1.25, 0, 1);
      }
      if (collapseScale < 0.999) { x *= collapseScale; y = lerp(baseY + 0.08, y, collapseScale); z *= collapseScale; }
      x += Math.max(0, y - baseY) * wind;

      const rx1 = x * cY + z * sY, rz1 = -x * sY + z * cY;
      const ry2 = y * cP - rz1 * sP, rz2 = y * sP + rz1 * cP + 3.05;
      if (rz2 < 0.35) continue;
      const persp = fov / rz2;
      const sx = cx + rx1 * scale * persp, sy = cy - ry2 * scale * persp;
      const sz = p.sz * Math.min(1.55, persp * 0.94);
      const a = clamp(alpha * (0.86 + 0.14 * Math.sin(now * 0.003 + p.tw)) * (0.45 + 0.55 / (rz2 * 0.35)), 0, 1);
      ctx.fillStyle = `rgba(${p.r},${p.g},${p.b},${a.toFixed(2)})`;
      ctx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz);
    }

    rafId = requestAnimationFrame(render);
  }

  window.addEventListener("resize", resize);
  resize();
  buildBouquet(currentKey);
  rafId = requestAnimationFrame(render);

  function setActive(on) {
    active = on;
    canvas.classList.toggle("bg-layer-active", on);
    if (on) {
      resize();
      lastFrame = performance.now();
      if (!rafId) rafId = requestAnimationFrame(render);
    }
  }

  window.BloomApp.studio = { setActive, setBouquet, replay, setAutoLoop, setHandOff };
})();
