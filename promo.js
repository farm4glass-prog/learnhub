/* FARM4GLASS — promo.js
   - Trailer sits NEXT TO the hero text (not below it), 8 scenes built from mock site UI
   - Music: promo-track.mp3 (30s clip cut on the beat; scenes are 8 beats each so cuts land on the music)
   - Small UI sound effects are synthesized live (no extra files)
   - Interactive layer: cursor light, magnetic buttons, ripples, card spotlight + tilt, scroll bar
   - Feature story, Team tab, animal hop (kept from the current version)
   Plain script, no dependencies. index.html needs no changes. */
(function () {
  "use strict";

  const land = document.getElementById("landingPage");
  const hero = document.getElementById("hero");
  if (!land || !hero) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------------------ settings */
  const AUDIO_SRC = "promo1-track.mp3";          // put this file next to index.html
  const BEAT = 0.4902;                          // the song is ~122.4 BPM
  const SCENE_S = BEAT * 8;                     // every scene = 8 beats
  const SCENE_MS = Math.round(SCENE_S * 1000);

  /* ------------------------------------------------------------ content */
  const FEATURES = [
    ["Test prep", "Human-made videos and practice questions sorted by clusters and instructional areas.",
      '<div class="m-q"><b>Which is a channel of distribution?</b><span>Price skimming</span><span class="ok">Wholesaler to retailer</span><span>Brand image</span></div>'],
    ["Roleplays", "4K+ practice roleplays that match the new 26-27 format. Human-made roleplay courses with videos and practice activities to guide you.",
      '<div class="m-rp"><strong>4K+</strong><span>practice roleplays</span><em>10:00 prep</em></div>'],
    ["Written", "Human-made written event courses and activities to guide you, plus free HUMAN written feedback.",
      '<div class="m-doc"><b>Executive Summary</b><i></i><i></i><i></i><i></i><p>Great hook. Add your budget here.</p></div>'],
    ["Games", "Krillion and daily games like Word Guess, Cluster Connections, Hidden Terms and Buzz Words.",
      '<div class="m-game">' + [..."GLASS"].map((c, i) => `<span style="--i:${i}">${c}</span>`).join("") + "<p>Word Guess</p></div>"],
    ["Study plan", "Plan around your conference for your test, written and roleplay prep.",
      '<div class="m-cal">' + Array.from({ length: 21 }, (_, i) => `<span style="--i:${i}" class="${i === 20 ? "comp" : [1, 3, 6, 8, 11, 13, 16, 18].includes(i) ? "study" : ""}"></span>`).join("") + "<p>Conference day, planned backwards</p></div>"]
  ];

  const ANIMALS = ["Chick", "Duckling", "Sheep", "Pig", "Bee", "Cow", "Goat"];
  const CHAPS = ["Welcome", "Your dashboard", "Practice", "Roleplays", "Written feedback", "Games", "Level up", "Join free"];
  const CURSOR = '<svg class="pv-cur" viewBox="0 0 24 24"><path d="M4 2l16 9-7 2-3 7z" fill="#0a1a2b" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';

  const L = (t, s = 0) => [...t].map((c, i) => `<b style="--i:${s + i}">${c === " " ? "&nbsp;" : c}</b>`).join("");
  const win = (url, inner) => `<div class="pv-win"><div class="pv-bar"><i></i><i></i><i></i><span>${url}</span></div>${inner}</div>`;
  const confetti = () => {
    const colors = ["#38bdf8", "#ffffff", "#7dd3fc", "#f5b820", "#167db5"];
    return '<div class="pv-confetti">' + Array.from({ length: 28 }, (_, i) =>
      `<i style="--x:${Math.round(Math.random() * 100)}%;--c:${colors[i % 5]};--t:${(Math.random() * 2.2).toFixed(2)}s"></i>`).join("") + "</div>";
  };

  const WORD_ROWS = [
    ["BRAND", "xxgxx"], ["SALES", "yyyxg"], ["GLASS", "ggggg"]
  ];
  const tiles = WORD_ROWS.map(([w, k], r) => [...w].map((ch, c) =>
    `<span class="pv-tile" style="--r:${r};--c:${c};--bg:${k[c] === "g" ? "#22c55e" : k[c] === "y" ? "#f5b820" : "#7b93ab"}">${ch}</span>`).join("")).join("");

  const SCENES = [
    // 1 — cold open
    `<div class="pv-in"><h3 class="pv-mega"><span class="ln">${L("Win", 0)}</span><span class="ln sky">${L("glass.", 3)}</span><span class="pv-glint"></span></h3>
      <p class="pv-sub" style="--d:1.2s">Free DECA prep, built by people who have actually won it.</p></div>`,

    // 2 — dashboard
    `<div class="pv-in">${win("farm4glass.com / dashboard",
      `<div class="pv-app"><div class="pv-side">${["Dashboard", "Courses", "Practice Material", "Study Planner", "Play Center"].map((t, i) => `<div style="--i:${i}">${t}</div>`).join("")}</div>
       <div class="pv-main"><div class="pv-stats">
         <div class="pv-stat" style="--i:0"><b class="pv-n" data-to="1250" data-delay="700">0</b><small>Total XP</small></div>
         <div class="pv-stat" style="--i:1"><b class="pv-n" data-to="12" data-delay="820">0</b><small>Day streak</small></div>
         <div class="pv-stat" style="--i:2"><b class="pv-n" data-to="38" data-delay="940">0</b><small>Lessons done</small></div></div>
       <div class="pv-animal"><strong>Cow</strong> &nbsp;·&nbsp; Level 6<div class="pv-xpbar"><i></i></div></div></div></div>`)}
      <p class="pv-line" style="--d:1.7s">Your whole prep. One place.</p></div>`,

    // 3 — quiz
    `<div class="pv-in">${win("farm4glass.com / courses / marketing",
      `<div class="pv-qbody"><div class="pv-qmeta">Marketing · Unit 4 · Question 3 of 10</div>
       <div class="pv-qtext">Which channel of distribution has no intermediaries?</div>
       <div class="pv-opt" style="--i:0">A &nbsp; Indirect channel</div>
       <div class="pv-opt good" style="--i:1">B &nbsp; Direct channel${CURSOR}</div>
       <div class="pv-opt" style="--i:2">C &nbsp; Wholesale channel</div><div class="pv-toast">+25 XP</div></div>`)}
      <p class="pv-line" style="--d:1.1s">Practice that explains every answer.</p></div>`,

    // 4 — roleplay
    `<div class="pv-in">${win("farm4glass.com / roleplays",
      `<div class="pv-rp"><div><div class="pv-rp-tag">Roleplay · Principles of Marketing</div>
       <span class="pv-type">Pitch a promotion plan for a new bakery.</span>
       <div class="pv-pis"><div class="pv-pi" style="--i:0">Explain the nature of promotion</div><div class="pv-pi" style="--i:1">Identify the target market</div><div class="pv-pi" style="--i:2">Describe promotional mix elements</div></div></div>
       <div class="pv-ring"><svg viewBox="0 0 120 120"><circle class="bg" cx="60" cy="60" r="52"/><circle class="fg" cx="60" cy="60" r="52"/></svg><span>10:00<small>prep time</small></span></div></div>`)}
      <p class="pv-line" style="--d:1s">4K+ roleplays, on the clock.</p></div>`,

    // 5 — written feedback
    `<div class="pv-in">${win("farm4glass.com / written / executive-summary",
      `<div class="pv-doc"><div><div class="pv-rp-tag">Written event · Executive Summary</div>
       <h4 class="pv-h4">Executive Summary</h4>
       <div class="pv-ln" style="--i:0;--w:100%"></div><div class="pv-ln" style="--i:1;--w:92%"></div>
       <div class="pv-ln hl" style="--i:2;--w:78%"></div><div class="pv-ln" style="--i:3;--w:96%"></div><div class="pv-ln" style="--i:4;--w:60%"></div></div>
       <div class="pv-note"><div class="pv-av">H</div><div><b>Great hook. Add your budget here.</b><small>Free human feedback</small></div></div></div>`)}
      <p class="pv-line" style="--d:1s">Real feedback from real people.</p></div>`,

    // 6 — games
    `<div class="pv-in">${win("farm4glass.com / play-center",
      `<div class="pv-games"><div><div class="pv-rp-tag">Word Guess · Daily</div><div class="pv-tiles">${tiles}</div></div>
       <div class="pv-glist">${["Word Guess", "Cluster Connections", "Hidden Terms", "Buzz Words", "Krillion"].map((g, i) => `<div class="${i === 0 ? "act" : ""}" style="--i:${i}">${g}</div>`).join("")}</div></div>`)}
      <p class="pv-line" style="--d:1s">Daily games that make studying fun.</p></div>`,

    // 7 — level up
    `<div class="pv-in"><p class="pv-line pv-big" style="--d:.1s">Level up your animal.</p>
      <div class="pv-track"><span class="pv-fill"></span>${ANIMALS.map((a, i) => `<div class="pv-node" style="--i:${i}"><div class="pv-dot">${i + 1}</div><small>${a}</small></div>`).join("")}</div>
      <p class="pv-sub" style="--d:2.4s">Earn XP on every lesson, evolve from Chick to Goat, and climb the leaderboard.</p></div>`,

    // 8 — join
    `<div class="pv-in">${confetti()}<h3 class="pv-mega pv-end"><span class="ln">${L("Go get", 0)}</span><span class="ln sky">${L("the glass.", 6)}</span></h3>
      <button class="pv-cta" type="button">Start free with Google</button>
      <div class="pv-stats3"><div style="--i:0"><b>4K+</b><small>practice roleplays</small></div><div style="--i:1"><b>17</b><small>event courses</small></div><div style="--i:2"><b>$0</b><small>always free</small></div></div></div>`
  ];

  // [seconds into the scene, sound effect]
  const SFX = [
    [[0.1, "whoosh"], [1.2, "chime"]],
    [[0.1, "whoosh"], [0.7, "pop"], [0.82, "pop"], [0.94, "pop"], [1.1, "pop"]],
    [[0.1, "whoosh"], [2.4, "click"], [2.5, "chime"]],
    [[0.1, "whoosh"], [1.9, "tick"], [2.45, "tick"], [3.0, "tick"]],
    [[0.1, "whoosh"], [1.9, "pop"], [2.1, "chime"]],
    [[0.1, "whoosh"], [1.35, "tick"], [2.35, "tick"], [3.35, "chime"]],
    [[0.1, "whoosh"], [0.3, "pop"], [0.6, "pop"], [0.9, "pop"], [1.2, "pop"], [1.5, "pop"], [1.8, "pop"], [2.1, "pop"], [2.4, "chime"]],
    [[0.1, "whoosh"], [0.8, "chime"]]
  ];

  /* ------------------------------------------------------------ sound */
  // Song: a normal <audio> element. Effects: tiny Web Audio synth layered on top.
  let song = null;
  function songInit() {
    if (song) return;
    song = new Audio(AUDIO_SRC);
    song.preload = "auto";
    song.volume = 0;
  }
  function songTo(sec) { try { song.currentTime = sec; } catch (e) { /* metadata not loaded yet */ } }
  function songFade(to, ms) {
    if (!song) return;
    clearInterval(song._f);
    const from = song.volume, t0 = performance.now();
    song._f = setInterval(() => {
      const p = Math.min(1, (performance.now() - t0) / ms);
      song.volume = Math.max(0, Math.min(1, from + (to - from) * p));
      if (p >= 1) { clearInterval(song._f); if (to === 0) song.pause(); }
    }, 40);
  }

  const AU = { ctx: null, m: null, nb: null };
  function auInit() {
    if (AU.ctx) return;
    try {
      const C = window.AudioContext || window.webkitAudioContext, c = new C();
      const comp = c.createDynamicsCompressor();
      AU.m = c.createGain(); AU.m.gain.value = 0.55; AU.m.connect(comp); comp.connect(c.destination);
      const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      AU.nb = b; AU.ctx = c;
    } catch (e) { /* no Web Audio: song still plays */ }
  }
  const env = (g, t, pk, dur) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pk, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); };
  function osc(type, f, t, dur, pk, cut) {
    const c = AU.ctx, o = c.createOscillator(), g = c.createGain(), n = c.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f, t); n.type = "lowpass"; n.frequency.value = cut || 3000; env(g, t, pk, dur);
    o.connect(n); n.connect(g); g.connect(AU.m); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(t, dur, pk, type, f0, f1) {
    const c = AU.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = AU.nb; f.type = type; f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, pk, dur); s.connect(f); f.connect(g); g.connect(AU.m); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.05);
  }
  function sfx(kind) {
    if (!AU.ctx) return;
    const t = AU.ctx.currentTime + 0.01;
    if (kind === "whoosh") noise(t, 0.5, 0.14, "bandpass", 400, 4000);
    else if (kind === "pop") osc("sine", 520 + Math.random() * 160, t, 0.14, 0.14, 5000);
    else if (kind === "click") osc("square", 900, t, 0.05, 0.05, 3500);
    else if (kind === "tick") { osc("triangle", 1100, t, 0.12, 0.1, 5000); osc("triangle", 1650, t + 0.05, 0.14, 0.07, 5000); }
    else if (kind === "chime") [880, 1318.5, 1760].forEach((f, i) => osc("sine", f, t + i * 0.07, 0.8, 0.08, 6000));
  }

  /* ------------------------------------------------------------ build */
  // Hero becomes two columns: text on the left, trailer on the right.
  const copy = document.createElement("div");
  copy.className = "pv-copy";
  [...hero.children].forEach(n => {
    if (n.matches(".hero-visual,.float-shapes")) return;
    const pos = getComputedStyle(n).position;
    if (pos === "absolute" || pos === "fixed") return;
    copy.appendChild(n);
  });
  [...copy.children].forEach((c, i) => c.style.setProperty("--k", i));
  hero.appendChild(copy);

  const promo = document.createElement("div");
  promo.id = "promo";
  promo.className = "pv-video";
  promo.setAttribute("role", "region");
  promo.setAttribute("aria-label", "Farm4Glass trailer");
  promo.innerHTML = `<div class="pv-box"><div class="pv-stage" id="pvStage" tabindex="0" aria-label="Farm4Glass trailer. Press space to pause.">
      <div class="pv-aurora"><i></i><i></i><i></i></div>
      <div class="pv-top"><span class="pv-chap" id="pvChap">Welcome</span><span id="pvCount">1 / ${SCENES.length}</span></div>
      ${SCENES.map(h => `<div class="pv-scene">${h}</div>`).join("")}
      <div class="pv-bottom"><div class="pv-segs">${SCENES.map((s, i) => `<button class="pv-seg" type="button" aria-label="Scene ${i + 1}"><b></b></button>`).join("")}</div>
        <button class="pv-btn" id="pvPlay" type="button"></button><button class="pv-btn" id="pvSound" type="button"></button></div>
      <div class="pv-start-wrap" id="pvStartWrap"><button class="pv-start" id="pvStart" type="button"><span class="eq"><i></i><i></i><i></i></span>Play with sound</button>
        <button class="pv-muted" id="pvMuted" type="button">or watch it muted</button></div>
    </div></div>`;
  hero.appendChild(promo);

  function countUp(el) {
    const to = +el.getAttribute("data-to"), t0 = performance.now() + (+el.getAttribute("data-delay") || 0), d = 1100;
    el.textContent = "0";
    (function f(n) {
      if (n < t0) return requestAnimationFrame(f);
      const p = Math.min(1, (n - t0) / d), e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(to * e).toLocaleString();
      if (p < 1) requestAnimationFrame(f);
    })(performance.now());
  }

  /* ------------------------------------------------------------ player */
  (function wire() {
    const stage = promo.querySelector("#pvStage");
    const scenes = [...stage.querySelectorAll(".pv-scene")];
    const segs = [...stage.querySelectorAll(".pv-seg")];
    const playBtn = promo.querySelector("#pvPlay"), soundBtn = promo.querySelector("#pvSound");
    const wrap = promo.querySelector("#pvStartWrap"), chap = promo.querySelector("#pvChap"), count = promo.querySelector("#pvCount");
    const N = SCENES.length;
    let idx = 0, timer = null, sfxTimers = [], playing = false, soundOn = false, userPaused = false, inView = false, hiddenPause = false;

    const I_PAUSE = '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
    const I_PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>';
    const I_ON = '<svg viewBox="0 0 24 24"><path d="M3 10v4h4l5 4V6L7 10H3zm13.5 2a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/></svg>Sound on';
    const I_OFF = '<svg viewBox="0 0 24 24"><path d="M3 10v4h4l5 4V6L7 10H3zm12.6 2 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4z"/></svg>Sound off';

    const clearSfx = () => { sfxTimers.forEach(clearTimeout); sfxTimers = []; };

    // keep the song on the same beat as the visible scene
    function songSync() {
      if (!song) return;
      const want = idx * SCENE_S;
      if (song.paused) {
        songTo(want);
        const p = song.play();
        if (p && p.catch) p.catch(() => {});
        songFade(0.7, 500);
      } else if (Math.abs(song.currentTime - want) > 0.35) songTo(want);
    }
    function syncAudio() {
      if (soundOn && playing) songSync();
      else if (song && !song.paused) songFade(0, 250);
    }

    function show(i) {
      idx = (i + N) % N;
      scenes.forEach((s, k) => s.classList.toggle("on", k === idx));
      segs.forEach((s, k) => {
        s.classList.remove("active"); s.classList.toggle("done", k < idx);
        if (k === idx) { void s.offsetWidth; s.style.setProperty("--dur", SCENE_MS + "ms"); s.classList.add("active"); }
      });
      count.textContent = (idx + 1) + " / " + N;
      chap.textContent = CHAPS[idx];
      scenes[idx].querySelectorAll(".pv-n").forEach(countUp);
      clearSfx();
      if (soundOn && playing) {
        SFX[idx].forEach(e => sfxTimers.push(setTimeout(() => sfx(e[1]), e[0] * 1000)));
        songSync();
      }
    }
    function tick() { clearTimeout(timer); if (playing) timer = setTimeout(() => { show(idx + 1); tick(); }, SCENE_MS); }
    function setPlaying(on) {
      playing = on; stage.classList.toggle("paused", !on);
      playBtn.innerHTML = on ? I_PAUSE : I_PLAY; playBtn.setAttribute("aria-label", on ? "Pause" : "Play");
      if (on) { show(idx); tick(); } else { clearTimeout(timer); clearSfx(); }
      syncAudio();
    }
    function setSound(on) {
      soundOn = on; soundBtn.innerHTML = on ? I_ON : I_OFF;
      if (on) { auInit(); songInit(); show(idx); }   // restart the scene so everything lines up with the music
      syncAudio();
    }
    function toggle() { userPaused = playing; setPlaying(!playing); }

    stage.addEventListener("click", e => {
      if (e.target.closest(".pv-bottom,.pv-cta,.pv-start-wrap")) return;
      toggle();
    });
    stage.addEventListener("keydown", e => {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(); }
      if (e.key === "ArrowRight") { show(idx + 1); if (playing) tick(); }
      if (e.key === "ArrowLeft") { show(idx - 1); if (playing) tick(); }
    });
    playBtn.addEventListener("click", toggle);
    soundBtn.addEventListener("click", () => { setSound(!soundOn); if (soundOn && !playing) setPlaying(true); });
    segs.forEach((s, k) => s.addEventListener("click", () => { show(k); if (playing) tick(); else setPlaying(true); }));

    promo.querySelector("#pvStart").addEventListener("click", () => {   // the click unlocks audio
      wrap.classList.add("gone"); idx = 0; userPaused = false;
      auInit(); songInit();
      soundOn = true; soundBtn.innerHTML = I_ON;
      setPlaying(false); setPlaying(true);
    });
    promo.querySelector("#pvMuted").addEventListener("click", () => wrap.classList.add("gone"));
    promo.querySelector(".pv-cta").addEventListener("click", () => { const l = document.getElementById("landingLogin"); if (l) l.click(); });

    stage.addEventListener("pointermove", e => {
      const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      stage.style.setProperty("--mx", x + "px"); stage.style.setProperty("--my", y + "px");
      stage.style.setProperty("--px", (x / r.width - 0.5).toFixed(3)); stage.style.setProperty("--py", (y / r.height - 0.5).toFixed(3));
    }, { passive: true });
    stage.addEventListener("pointerleave", () => { stage.style.setProperty("--px", 0); stage.style.setProperty("--py", 0); });

    soundBtn.innerHTML = I_OFF; show(0); setPlaying(false);

    // play while on screen, pause when scrolled away or the tab is hidden
    if (!calm && "IntersectionObserver" in window) {
      new IntersectionObserver(en => {
        inView = en[0].isIntersecting;
        if (inView && !playing && !userPaused) setPlaying(true);
        if (!inView && playing) setPlaying(false);
      }, { threshold: 0.35 }).observe(stage);
    }
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && playing) { hiddenPause = true; setPlaying(false); }
      else if (!document.hidden && hiddenPause) { hiddenPause = false; if (inView && !userPaused) setPlaying(true); }
    });
  })();

  /* ------------------------------------------------------------ feature story (replaces the bento grid) */
  const features = document.getElementById("features");
  if (features) {
    const head = features.querySelector(".section-head"), grid = features.querySelector(".features-grid");
    if (head) head.innerHTML = "<h2>Everything in one barn.</h2>";
    if (grid) grid.outerHTML = '<div class="f4p-story">' + FEATURES.map(f =>
      `<article class="f4p-row"><div><h3>${f[0]}</h3><p>${f[1]}</p></div><div class="f4p-demo">${f[2]}</div></article>`).join("") + "</div>";
    features.classList.add("in");
    const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle("on", e.isIntersecting)), { threshold: 0.35 });
    features.querySelectorAll(".f4p-row").forEach(r => io.observe(r));
  }
  const stat = hero.querySelector(".hs-num");
  if (stat) stat.textContent = "4K+";

  /* ------------------------------------------------------------ Team as its own tab (#team) */
  const links = land.querySelector(".nav-links");
  const team = document.getElementById("team");
  if (links && team) {
    const a = document.createElement("a");
    a.href = "#team";
    a.textContent = "Team";
    links.insertBefore(a, document.getElementById("landingLogin"));
    const route = () => {
      const on = location.hash === "#team";
      const was = land.classList.contains("f4p-team");
      land.classList.toggle("f4p-team", on);
      a.classList.toggle("current", on);
      if (on) { team.classList.add("in"); scrollTo(0, 0); }
      else if (was) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    };
    addEventListener("hashchange", route);
    route();
  }

  /* ------------------------------------------------------------ interactive layer (landing + portal) */
  const CARDS = ".course-card-new,.stat-card,.feature-card,.pl-mode,.team-card,.guest-card,.gs-card,.roadmap-card,.blog-card,.widget,.pasture-row,.lesson-row";
  const MAG = ".btn-primary,.btn-ghost,.nav-login-btn,.barn-btn,.pv-cta";
  const RIP = ".btn-primary,.barn-btn,.complete-btn,.pv-cta";
  const up = (t, s) => (t && t.closest ? t.closest(s) : null);

  const glow = document.createElement("div"); glow.className = "f4g-glow";
  const bar = document.createElement("div"); bar.className = "f4g-scrollbar";
  document.body.appendChild(bar); document.body.appendChild(glow);
  let gx = 0, gy = 0, tx = 0, ty = 0, raf = 0;
  function glowLoop() {
    gx += (tx - gx) * 0.14; gy += (ty - gy) * 0.14;
    glow.style.transform = `translate3d(${gx}px,${gy}px,0)`;
    raf = (Math.abs(tx - gx) > 0.5 || Math.abs(ty - gy) > 0.5) ? requestAnimationFrame(glowLoop) : 0;
  }

  if (!calm) {
    document.addEventListener("pointermove", e => {
      if (e.pointerType === "touch") return;
      glow.classList.toggle("on", !land.classList.contains("hidden"));
      tx = e.clientX; ty = e.clientY; if (!raf) raf = requestAnimationFrame(glowLoop);

      const c = up(e.target, CARDS);
      if (c) {
        const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        c.style.setProperty("--mx", x + "px"); c.style.setProperty("--my", y + "px");
        c.style.setProperty("--rx", ((y / r.height - 0.5) * -7).toFixed(2) + "deg");
        c.style.setProperty("--ry", ((x / r.width - 0.5) * 7).toFixed(2) + "deg");
      }
      const m = up(e.target, MAG);
      if (m) {
        const b = m.getBoundingClientRect();
        m.style.translate = ((e.clientX - (b.left + b.width / 2)) * 0.22).toFixed(1) + "px " + ((e.clientY - (b.top + b.height / 2)) * 0.32).toFixed(1) + "px";
      }
    }, { passive: true });
    document.addEventListener("pointerout", e => {
      const c = up(e.target, CARDS);
      if (c && !c.contains(e.relatedTarget)) { c.style.removeProperty("--rx"); c.style.removeProperty("--ry"); }
      const m = up(e.target, MAG);
      if (m && !m.contains(e.relatedTarget)) m.style.translate = "";
    });
  }

  document.addEventListener("click", e => {
    const b = up(e.target, RIP);
    if (!b || calm) return;
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2, d = document.createElement("span");
    d.className = "f4g-ripple";
    d.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    b.appendChild(d); setTimeout(() => d.remove(), 650);
  });

  addEventListener("scroll", () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${h > 0 ? Math.min(1, scrollY / h) : 0})`;
  }, { passive: true });

  // Tap your animal card to make it hop.
  const pet = document.getElementById("dashAnimalCard");
  pet?.addEventListener("click", () => {
    pet.classList.remove("f4p-hop");
    void pet.offsetWidth;
    pet.classList.add("f4p-hop");
    window.f4gBurstFrom?.(pet, 18);
  });
})();
