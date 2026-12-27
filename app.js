// v3-horizontal-fullbloom controller:
// - Horizontal scrolling via mouse wheel, trackpad, drag, keyboard arrows, and top chapter rail
// - Seamless full-screen looping background flowers (Lily..Mixed + WebGL Lycoris radiata)
// - Opening envelope curtain, editable notes, photo slot uploads, Fill Grid, and Web Audio music
(function () {
  const App = window.BloomApp || {};
  const STORAGE_KEY = "birthday_scrapbook_text_v10";
  const vp = document.getElementById("hViewport");
  const progressFill = document.getElementById("scrollProgressFill");

  // 1. Apply placeholder artworks to all 14 photo slots
  const art = window.ScrapbookArt || {};
  Object.keys(art).forEach((k) => {
    const el = document.getElementById("slot-" + k);
    if (el) el.style.backgroundImage = art[k];
  });

  // 2. Letter-by-letter "happy / birthday" animation
  function playTitleAnimation() {
    const l1 = document.getElementById("titleLine1"), l2 = document.getElementById("titleLine2");
    l1.innerHTML = ""; l2.innerHTML = "";
    let d = 90;
    [{ el: l1, text: "Happy" }, { el: l2, text: "Birthday" }].forEach((w) => {
      for (let i = 0; i < w.text.length; i++) {
        const s = document.createElement("span");
        s.className = "title-char"; s.textContent = w.text[i]; s.style.animationDelay = d + "ms";
        w.el.appendChild(s); d += 95;
      }
      d += 110;
    });
  }

  function onIntroReveal() {
    playTitleAnimation();
    if (window.ScrapbookFX && window.ScrapbookFX.rebuildVine) setTimeout(window.ScrapbookFX.rebuildVine, 180);
    setTimeout(() => {
      const t = document.getElementById("toast");
      t.classList.add("show");
      setTimeout(() => t.classList.remove("show"), 4600);
    }, 1050);
  }
  App.onIntroReveal = onIntroReveal;

  document.getElementById("skipCurtainBtn").addEventListener("click", () => {
    if (App.intro) App.intro.dismissInstant();
  });
  document.getElementById("reopenEnvelopeBtn").addEventListener("click", () => {
    vp.scrollTo({ left: 0, behavior: "smooth" });
    setTimeout(() => { if (App.intro) App.intro.reopen(); }, 350);
  });
  document.getElementById("backToStartBtn").addEventListener("click", () => vp.scrollTo({ left: 0, behavior: "smooth" }));

  // 3. Full-screen looping background orchestrator:
  //    7 point-cloud bouquets (v5 Hydrangea) + v5 Lycoris + v5 Silk Peonies + 4-pass WebGL (Stargazer, Mist, Lotus)
  let currentBg = "lily";
  let loopOn = true;
  let showWeb = true;
  let showFuzz = true;
  const HD_ORDER = ["stargazer", "mist", "lotus"];

  function setDockActive(key) {
    document.querySelectorAll(".bouquet-pill").forEach((b) => b.classList.toggle("active", b.dataset.bouquet === key));
  }

  function selectBgFlower(key) {
    currentBg = key;
    setDockActive(key);
    const isHd = HD_ORDER.includes(key);
    const isLycoris = key === "lycoris";
    const isSilk = key === "silk";
    if (App.studio) App.studio.setActive(!isHd && !isLycoris && !isSilk);
    if (App.lycoris) {
      App.lycoris.setActive(isLycoris);
      if (isLycoris) App.lycoris.replay();
    }
    if (App.silk) {
      App.silk.setActive(isSilk);
      if (isSilk) App.silk.replay();
    }
    if (App.hd) {
      if (isHd) App.hd.select(key);
      else App.hd.setActive(false);
    }
    if (!isHd && !isLycoris && !isSilk && App.studio) App.studio.setBouquet(key);
  }

  App.selectBgFlower = selectBgFlower;
  App.onBgBouquetChange = (nextKey) => { currentBg = nextKey; setDockActive(nextKey); };

  if (App.studio) App.studio.setHandOff(() => selectBgFlower("lycoris"));
  if (App.lycoris) App.lycoris.setOnDone(() => selectBgFlower("stargazer"));
  if (App.silk) App.silk.setOnDone(() => selectBgFlower("mist"));
  if (App.hd) {
    App.hd.setOnDone((doneKey) => {
      if (doneKey === "stargazer") selectBgFlower("silk");
      else if (doneKey === "mist") selectBgFlower("lotus");
      else selectBgFlower("lily");
    });
  }

  document.querySelectorAll(".bouquet-pill").forEach((b) => {
    b.addEventListener("click", () => selectBgFlower(b.dataset.bouquet));
  });
  document.getElementById("bgLoopBtn").addEventListener("click", (e) => {
    loopOn = !loopOn;
    e.currentTarget.textContent = "Loop: " + (loopOn ? "On" : "Off");
    if (App.studio) App.studio.setAutoLoop(loopOn);
    if (App.lycoris) App.lycoris.setAutoLoop(loopOn);
    if (App.silk) App.silk.setAutoLoop(loopOn);
    if (App.hd) App.hd.setAutoLoop(loopOn);
  });
  document.getElementById("bgReplayBtn").addEventListener("click", () => {
    if (currentBg === "lycoris" && App.lycoris) App.lycoris.replay();
    else if (currentBg === "silk" && App.silk) App.silk.replay();
    else if (HD_ORDER.includes(currentBg) && App.hd) App.hd.replay();
    else if (App.studio) App.studio.replay();
  });
  document.getElementById("hdWebBtn").addEventListener("click", (e) => {
    showWeb = !showWeb;
    e.currentTarget.classList.toggle("active", showWeb);
    if (App.hd) App.hd.setShowWeb(showWeb);
  });
  document.getElementById("hdFuzzBtn").addEventListener("click", (e) => {
    showFuzz = !showFuzz;
    e.currentTarget.classList.toggle("active", showFuzz);
    if (App.hd) App.hd.setShowFuzz(showFuzz);
  });

  // 4. Horizontal Scrolling: Mouse wheel, Drag-to-pan, Arrows, Chapter Rail
  vp.addEventListener("wheel", (e) => {
    // Allow horizontal trackpads to scroll naturally; translate vertical wheel into smooth horizontal glide
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      vp.scrollLeft += e.deltaY * 1.15;
    }
  }, { passive: false });

  let isDragging = false, dragStartX = 0, dragScrollLeft = 0;
  vp.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button, a, input, [contenteditable]")) return;
    isDragging = true; dragStartX = e.clientX; dragScrollLeft = vp.scrollLeft;
    vp.classList.add("dragging");
  });
  window.addEventListener("pointermove", (e) => {
    if (!isDragging) return;
    vp.scrollLeft = dragScrollLeft - (e.clientX - dragStartX) * 1.25;
  });
  window.addEventListener("pointerup", () => { isDragging = false; vp.classList.remove("dragging"); });

  window.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || e.target.isContentEditable) return;
    if (e.key === "ArrowRight") vp.scrollBy({ left: window.innerWidth * 0.85, behavior: "smooth" });
    if (e.key === "ArrowLeft") vp.scrollBy({ left: -window.innerWidth * 0.85, behavior: "smooth" });
  });

  const railLinks = Array.from(document.querySelectorAll(".chapter-rail a"));
  const panels = Array.from(document.querySelectorAll(".panel"));
  railLinks.forEach((a) => {
    a.addEventListener("click", (e) => {
      e.preventDefault();
      const target = document.getElementById(a.dataset.panel);
      if (target) vp.scrollTo({ left: target.offsetLeft, behavior: "smooth" });
    });
  });

  function updateScrollUI() {
    const maxScroll = Math.max(1, vp.scrollWidth - vp.clientWidth);
    progressFill.style.width = `${Math.min(100, (vp.scrollLeft / maxScroll) * 100).toFixed(1)}%`;

    const centerX = vp.scrollLeft + vp.clientWidth * 0.5;
    let activeId = panels[0].id;
    panels.forEach((p) => { if (centerX >= p.offsetLeft) activeId = p.id; });
    railLinks.forEach((a) => a.classList.toggle("active", a.dataset.panel === activeId));

    if (window.ScrapbookFX && window.ScrapbookFX.updateVine) window.ScrapbookFX.updateVine();
  }
  vp.addEventListener("scroll", updateScrollUI, { passive: true });
  updateScrollUI();

  // 5. Photo click-to-view lightbox + Fill Grid override
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightboxImg");
  const bulkInput = document.getElementById("bulkFileInput");

  function openLightbox(slotKey) {
    const el = document.getElementById("slot-" + slotKey);
    if (!el) return;
    const raw = getComputedStyle(el).backgroundImage;
    const m = raw && raw.match(/url\(["']?([^"')]+)["']?\)/);
    if (!m) return;
    lightboxImg.src = m[1];
    lightbox.classList.add("show");
    lightbox.setAttribute("aria-hidden", "false");
  }
  function closeLightbox() {
    lightbox.classList.remove("show");
    lightbox.setAttribute("aria-hidden", "true");
  }

  document.querySelectorAll(".photo-slot").forEach((btn) => {
    btn.addEventListener("click", () => openLightbox(btn.dataset.slot));
  });
  document.getElementById("sonyCd").addEventListener("click", () => openLightbox("cd-disc"));
  document.getElementById("lightboxClose").addEventListener("click", closeLightbox);
  lightbox.addEventListener("click", (e) => { if (e.target === lightbox) closeLightbox(); });
  window.addEventListener("keydown", (e) => { if (e.key === "Escape") closeLightbox(); });

  function applyPhoto(slotKey, file) {
    if (!file || !slotKey) return;
    const target = document.getElementById("slot-" + slotKey);
    if (!target) return;
    target.style.backgroundImage = `url("${URL.createObjectURL(file)}")`;
  }
  document.getElementById("bulkUploadBtn").addEventListener("click", () => { bulkInput.value = ""; bulkInput.click(); });
  bulkInput.addEventListener("change", (e) => {
    const files = Array.from(e.target.files || []).slice(0, 15);
    files.forEach((f, idx) => applyPhoto("grid-" + (idx + 1), f));
    if (files.length > 0) vp.scrollTo({ left: document.getElementById("gallery").offsetLeft, behavior: "smooth" });
  });

  // 6. Editable postcard & birthday message persisted to localStorage
  const postcardEl = document.getElementById("postcardQuote");
  const finaleEl = document.getElementById("finaleMessage");
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved) { if (saved.postcard) postcardEl.textContent = saved.postcard; if (saved.finale) finaleEl.textContent = saved.finale; }
  } catch (_) {}
  function saveNotes() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ postcard: postcardEl.textContent.trim(), finale: finaleEl.textContent.trim() })); } catch (_) {}
  }
  postcardEl.addEventListener("input", saveNotes);
  finaleEl.addEventListener("input", saveNotes);

  // 7. Custom audio carried over from v3 ("Coming Up Roses.mp3") + upload fallback
  let ctx = null, gain = null, timer = null, step = 0, playing = false, customAudio = new Audio("Coming Up Roses.mp3");
  customAudio.loop = true;
  customAudio.volume = 0.65;
  const chords = [[55, 59, 62, 66], [52, 55, 59, 62], [48, 52, 55, 59], [50, 54, 57, 62]];
  const mel = [71, null, 74, 71, 69, null, 67, null, 69, null, 71, 67, 66, null, 62, null];
  const m2f = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function playTone(freq, dur, vol, type) {
    const now = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(freq, now);
    f.type = "lowpass"; f.frequency.setValueAtTime(1250, now);
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(vol, now + 0.14); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(f); f.connect(g); g.connect(gain); o.start(now); o.stop(now + dur + 0.05);
  }
  function updateMusicUI() {
    document.getElementById("musicBtn").classList.toggle("playing", playing);
    document.getElementById("musicLabel").textContent = playing ? "Playing" : "Music";
  }
  function toggleMusic() {
    if (customAudio) {
      if (playing) { customAudio.pause(); playing = false; } else { customAudio.play().catch(() => {}); playing = true; }
      updateMusicUI(); return;
    }
    if (playing) { clearInterval(timer); timer = null; playing = false; updateMusicUI(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!ctx && AC) { ctx = new AC(); gain = ctx.createGain(); gain.gain.value = 0.2; gain.connect(ctx.destination); }
    if (ctx && ctx.state === "suspended") ctx.resume();
    playing = true; updateMusicUI();
    const tick = () => {
      const b = step % 16;
      if (b % 4 === 0) chords[(b / 4) % chords.length].forEach((m) => playTone(m2f(m), 3.4, 0.06, "sine"));
      if (mel[b] !== null) playTone(m2f(mel[b]), 1.6, 0.07, "triangle");
      step++;
    };
    tick(); timer = setInterval(tick, 680);
  }
  App.ensureMusic = () => { if (!playing) toggleMusic(); };
  document.getElementById("musicBtn").addEventListener("click", toggleMusic);
  document.getElementById("songInput").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    if (timer) { clearInterval(timer); timer = null; }
    if (customAudio) { customAudio.pause(); URL.revokeObjectURL(customAudio.src); }
    customAudio = new Audio(URL.createObjectURL(file)); customAudio.loop = true; customAudio.volume = 0.65;
    customAudio.play().then(() => { playing = true; updateMusicUI(); }).catch(() => {});
  });
})();
