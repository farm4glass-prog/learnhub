/* =========================================================================
   FARM4GLASS — PROMO TRAILER + INTERACTIVE LAYER
   Plain script, no dependencies, no audio or video files. It builds the
   trailer itself and inserts it after #hero.

   - 7-scene trailer built from real-looking UI (dashboard, quiz, roleplay,
     levels, leaderboard) with a generated soundtrack and sound effects.
   - Cursor light, magnetic buttons, click ripples, hero parallax, count-up
     stats, card spotlight + tilt, scroll bar.
   ========================================================================= */
(function () {
  "use strict";

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var BPM = 112, BEAT = 60 / BPM, SCENE_MS = Math.round(BEAT * 8 * 1000);

  /* ------------------------------------------------------------ scene html */
  function L(t, s) {
    var o = "", i = s || 0;
    for (var k = 0; k < t.length; k++) o += '<b style="--i:' + (i++) + '">' + (t[k] === " " ? "&nbsp;" : t[k]) + "</b>";
    return o;
  }
  function win(url, inner) {
    return '<div class="pv-win"><div class="pv-bar"><i></i><i></i><i></i><span>' + url + "</span></div>" + inner + "</div>";
  }
  function confetti() {
    var colors = ["#38bdf8", "#ffffff", "#7dd3fc", "#f59e0b", "#167db5"], o = "";
    for (var i = 0; i < 30; i++) o += '<i style="--x:' + Math.round(Math.random() * 100) + "%;--c:" + colors[i % 5] + ";--t:" + (Math.random() * 2.4).toFixed(2) + 's"></i>';
    return '<div class="pv-confetti">' + o + "</div>";
  }

  var ANIMALS = ["Chick", "Duckling", "Sheep", "Pig", "Bee", "Cow", "Goat"];
  var CHAPS = ["Welcome", "Your dashboard", "Practice", "Roleplays", "Level up", "Compete", "Join free"];
  var CURSOR = '<svg class="pv-cur" viewBox="0 0 24 24"><path d="M4 2l16 9-7 2-3 7z" fill="#0a1a2b" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';

  var SCENES = [
    '<div class="pv-in"><h3 class="pv-mega"><span class="ln">' + L("Win", 0) + '</span><span class="ln sky">' + L("glass.", 3) + '</span><span class="pv-glint"></span></h3>' +
      '<p class="pv-sub" style="--d:1.3s">Free DECA prep, built by people who have actually won it.</p></div>',

    '<div class="pv-in">' + win("farm4glass.com / dashboard",
      '<div class="pv-app"><div class="pv-side"><div style="--i:0">Dashboard</div><div style="--i:1">Courses</div><div style="--i:2">Practice Material</div><div style="--i:3">Study Planner</div><div style="--i:4">Play Center</div></div>' +
      '<div class="pv-main"><div class="pv-stats">' +
        '<div class="pv-stat" style="--i:0"><b class="pv-n" data-to="1250" data-delay="1000">0</b><small>Total XP</small></div>' +
        '<div class="pv-stat" style="--i:1"><b class="pv-n" data-to="12" data-delay="1150">0</b><small>Day streak</small></div>' +
        '<div class="pv-stat" style="--i:2"><b class="pv-n" data-to="38" data-delay="1300">0</b><small>Lessons done</small></div></div>' +
      '<div class="pv-animal"><strong>Cow</strong> &nbsp;·&nbsp; Level 6<div class="pv-xpbar"><i></i></div></div></div></div>') +
      '<p class="pv-line" style="--d:2.2s">Your whole prep. One place.</p></div>',

    '<div class="pv-in">' + win("farm4glass.com / courses / marketing",
      '<div class="pv-qbody"><div class="pv-qmeta">MARKETING · UNIT 4 · QUESTION 3 OF 10</div>' +
      '<div class="pv-qtext">Which channel of distribution has no intermediaries?</div>' +
      '<div class="pv-opt" style="--i:0">A &nbsp; Indirect channel</div>' +
      '<div class="pv-opt good" style="--i:1">B &nbsp; Direct channel' + CURSOR + "</div>" +
      '<div class="pv-opt" style="--i:2">C &nbsp; Wholesale channel</div><div class="pv-toast">+25 XP</div></div>') +
      '<p class="pv-line" style="--d:1.6s">Practice that explains every answer.</p></div>',

    '<div class="pv-in">' + win("farm4glass.com / roleplays",
      '<div class="pv-rp"><div><div class="pv-rp-tag">ROLEPLAY · PRINCIPLES OF MARKETING</div>' +
      '<span class="pv-type">Recommend a promotion plan for a new bakery location.</span>' +
      '<div class="pv-pis"><div class="pv-pi" style="--i:0">Explain the nature of promotion</div><div class="pv-pi" style="--i:1">Identify the target market</div><div class="pv-pi" style="--i:2">Describe promotional mix elements</div></div></div>' +
      '<div class="pv-ring"><svg viewBox="0 0 120 120"><circle class="bg" cx="60" cy="60" r="52"/><circle class="fg" cx="60" cy="60" r="52"/></svg><span>10:00<small>prep time</small></span></div></div>') +
      '<p class="pv-line" style="--d:2s">Roleplays on the clock.</p></div>',

    '<div class="pv-in"><p class="pv-line" style="--d:.1s;margin-top:0;font-size:clamp(28px,5vw,64px);font-weight:900;letter-spacing:-.04em">Level up your animal.</p>' +
      '<div class="pv-track"><span class="pv-fill"></span>' +
      ANIMALS.map(function (a, i) { return '<div class="pv-node" style="--i:' + i + '"><div class="pv-dot">' + (i + 1) + "</div><small>" + a + "</small></div>"; }).join("") +
      '</div><p class="pv-sub" style="--d:1s">Earn XP on every lesson. Evolve from Chick to Goat. Spend Farm Tokens dressing it up.</p></div>',

    '<div class="pv-in"><p class="pv-line" style="--d:.1s;margin-top:0;font-size:clamp(28px,5vw,64px);font-weight:900;letter-spacing:-.04em">Climb the leaderboard.</p>' +
      '<div class="pv-board">' +
      [["Sri S.", "799 XP", 0, 1], ["Jordan K.", "612 XP", 1, 2], ["Maya R.", "540 XP", 2, 3], ["Alex P.", "498 XP", 3, 4], ["You", "820 XP", 4, 0]].map(function (r, i) {
        return '<div class="pv-row' + (r[0] === "You" ? " you" : "") + '" style="--a:' + r[2] + ";--b:" + r[3] + '"><em>' + (i + 1) + "</em><span>" + r[0] + "</span>" + r[1] + "</div>";
      }).join("") + "</div></div>",

    '<div class="pv-in">' + confetti() + '<h3 class="pv-mega" style="font-size:clamp(46px,9vw,130px)"><span class="ln">' + L("Go get", 0) + '</span><span class="ln sky">' + L("the glass.", 6) + "</span></h3>" +
      '<button class="pv-cta" type="button">Start free with Google</button>' +
      '<div class="pv-stats3"><div style="--i:0"><b>3K+</b><small>practice roleplays</small></div><div style="--i:1"><b>17</b><small>event courses</small></div><div style="--i:2"><b>$0</b><small>always free</small></div></div></div>'
  ];

  // [seconds into the scene, sound effect]
  var SFX = [
    [[0.15, "whoosh"], [1.3, "chime"]],
    [[0.15, "whoosh"], [1.0, "pop"], [1.15, "pop"], [1.3, "pop"], [1.5, "pop"]],
    [[0.15, "whoosh"], [3.3, "click"], [3.45, "chime"]],
    [[0.15, "whoosh"], [1.9, "tick"], [2.75, "tick"], [3.6, "tick"]],
    [[0.15, "whoosh"], [0.55, "pop"], [1.05, "pop"], [1.55, "pop"], [2.05, "pop"], [2.55, "pop"], [3.05, "pop"], [3.55, "chime"]],
    [[0.15, "whoosh"], [1.9, "whoosh"], [3.0, "chime"]],
    [[0.2, "whoosh"], [0.9, "chime"]]
  ];

  /* ------------------------------------------------------------ audio engine */
  var AU = { ctx: null, m: null, nb: null, step: 0, nextT: 0, iv: null };
  var CH = [[261.63, 329.63, 392], [196, 246.94, 293.66], [220, 261.63, 329.63], [174.61, 220, 261.63]];
  var ARP = [0, 1, 2, 1, 2, 1, 0, 1];

  function auInit() {
    if (AU.ctx) return true;
    try {
      var C = window.AudioContext || window.webkitAudioContext, c = new C();
      var comp = c.createDynamicsCompressor();
      AU.m = c.createGain(); AU.m.gain.value = 0; AU.m.connect(comp); comp.connect(c.destination);
      var b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      AU.nb = b; AU.ctx = c; return true;
    } catch (e) { return false; }
  }
  function env(g, t, pk, dur) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pk, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
  function osc(type, f, t, dur, pk, cut) {
    var c = AU.ctx, o = c.createOscillator(), g = c.createGain(), n = c.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f, t); n.type = "lowpass"; n.frequency.value = cut || 3000; env(g, t, pk, dur);
    o.connect(n); n.connect(g); g.connect(AU.m); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(t, dur, pk, type, f0, f1) {
    var c = AU.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = AU.nb; f.type = type; f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, pk, dur); s.connect(f); f.connect(g); g.connect(AU.m); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.05);
  }
  function kick(t) {
    var c = AU.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    env(g, t, 0.9, 0.28); o.connect(g); g.connect(AU.m); o.start(t); o.stop(t + 0.3);
  }
  function playStep(s, t) {
    var st = s % 16, ch = CH[Math.floor(s / 16) % 4];
    if (st % 4 === 0) kick(t);
    if (st % 4 === 2) noise(t, 0.05, 0.05, "highpass", 8000);
    if (st === 4 || st === 12) noise(t, 0.14, 0.16, "bandpass", 1600);
    if (st % 2 === 0) osc("triangle", ch[ARP[(st / 2) % 8]] * 2, t, 0.22, 0.07, 2600);
    if (st === 0 || st === 6 || st === 10) osc("sine", ch[0] / 2, t, 0.4, 0.22, 500);
  }
  function auStart() {
    if (!auInit()) return;
    var c = AU.ctx; if (c.state === "suspended") c.resume();
    AU.step = 0; AU.nextT = c.currentTime + 0.08;
    AU.m.gain.cancelScheduledValues(c.currentTime); AU.m.gain.setTargetAtTime(0.65, c.currentTime, 0.1);
    clearInterval(AU.iv);
    AU.iv = setInterval(function () {
      while (AU.nextT < c.currentTime + 0.15) { playStep(AU.step, AU.nextT); AU.nextT += BEAT / 4; AU.step++; }
    }, 30);
  }
  function auStop() {
    if (!AU.ctx) return;
    clearInterval(AU.iv); AU.m.gain.cancelScheduledValues(AU.ctx.currentTime); AU.m.gain.setTargetAtTime(0, AU.ctx.currentTime, 0.05);
  }
  function sfx(kind) {
    if (!AU.ctx) return;
    var t = AU.ctx.currentTime + 0.01;
    if (kind === "whoosh") noise(t, 0.5, 0.2, "bandpass", 400, 4000);
    else if (kind === "pop") osc("sine", 520 + Math.random() * 160, t, 0.14, 0.16, 5000);
    else if (kind === "click") osc("square", 900, t, 0.05, 0.06, 3500);
    else if (kind === "tick") { osc("triangle", 1100, t, 0.12, 0.12, 5000); osc("triangle", 1650, t + 0.05, 0.14, 0.08, 5000); }
    else if (kind === "chime") [880, 1318.5, 1760].forEach(function (f, i) { osc("sine", f, t + i * 0.07, 0.8, 0.1, 6000); });
  }

  /* --------------------------------------------------------------- build */
  function build() {
    var host = document.getElementById("hero");
    if (!host || document.getElementById("promo")) return;
    var sec = document.createElement("section");
    sec.id = "promo";
    sec.setAttribute("aria-label", "Farm4Glass trailer");
    sec.innerHTML =
      '<div class="pv-head"><h2>See Farm4Glass in 30 seconds.</h2><p>Tap to pause. Tap a bar to jump. Turn the sound on.</p></div>' +
      '<div class="pv-stage" id="pvStage" tabindex="0" aria-label="Farm4Glass trailer. Press space to pause.">' +
        '<div class="pv-aurora"><i></i><i></i><i></i></div>' +
        '<div class="pv-top"><span class="pv-chap" id="pvChap">Welcome</span><span id="pvCount">1 / ' + SCENES.length + "</span></div>" +
        SCENES.map(function (h) { return '<div class="pv-scene">' + h + "</div>"; }).join("") +
        '<div class="pv-bottom"><div class="pv-segs">' + SCENES.map(function (s, i) { return '<button class="pv-seg" type="button" aria-label="Scene ' + (i + 1) + '"><b></b></button>'; }).join("") + "</div>" +
          '<button class="pv-btn" id="pvPlay" type="button"></button><button class="pv-btn" id="pvSound" type="button"></button></div>' +
        '<div class="pv-start-wrap" id="pvStartWrap"><button class="pv-start" id="pvStart" type="button"><span class="eq"><i></i><i></i><i></i></span>Play with sound</button>' +
          '<button class="pv-muted" id="pvMuted" type="button">or watch it muted</button></div>' +
      "</div>";
    host.insertAdjacentElement("afterend", sec);
    wire(sec);
  }

  function countUp(el) {
    var to = +el.getAttribute("data-to"), t0 = performance.now() + (+el.getAttribute("data-delay") || 0), d = 1300;
    el.textContent = "0";
    (function f(n) {
      if (n < t0) return requestAnimationFrame(f);
      var p = Math.min(1, (n - t0) / d), e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(to * e).toLocaleString();
      if (p < 1) requestAnimationFrame(f);
    })(performance.now());
  }

  /* -------------------------------------------------------------- player */
  function wire(sec) {
    var stage = sec.querySelector("#pvStage");
    var scenes = [].slice.call(stage.querySelectorAll(".pv-scene"));
    var segs = [].slice.call(stage.querySelectorAll(".pv-seg"));
    var playBtn = sec.querySelector("#pvPlay"), soundBtn = sec.querySelector("#pvSound");
    var wrap = sec.querySelector("#pvStartWrap"), chap = sec.querySelector("#pvChap"), count = sec.querySelector("#pvCount");
    var N = SCENES.length, idx = 0, timer = null, sfxTimers = [], playing = false, soundOn = false, userPaused = false;

    var I_PAUSE = '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
    var I_PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>';
    var I_ON = '<svg viewBox="0 0 24 24"><path d="M3 10v4h4l5 4V6L7 10H3zm13.5 2a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/></svg>Sound on';
    var I_OFF = '<svg viewBox="0 0 24 24"><path d="M3 10v4h4l5 4V6L7 10H3zm12.6 2 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4z"/></svg>Sound off';

    function syncAudio() { if (soundOn && playing) auStart(); else auStop(); }
    function clearSfx() { sfxTimers.forEach(clearTimeout); sfxTimers = []; }

    function show(i) {
      idx = (i + N) % N;
      scenes.forEach(function (s, k) { s.classList.toggle("on", k === idx); });
      segs.forEach(function (s, k) {
        s.classList.remove("active"); s.classList.toggle("done", k < idx);
        if (k === idx) { void s.offsetWidth; s.style.setProperty("--dur", SCENE_MS + "ms"); s.classList.add("active"); }
      });
      count.textContent = (idx + 1) + " / " + N;
      chap.textContent = CHAPS[idx];
      [].forEach.call(scenes[idx].querySelectorAll(".pv-n"), countUp);
      clearSfx();
      if (soundOn && playing) SFX[idx].forEach(function (e) { sfxTimers.push(setTimeout(function () { sfx(e[1]); }, e[0] * 1000)); });
    }
    function tick() { clearTimeout(timer); if (playing) timer = setTimeout(function () { show(idx + 1); tick(); }, SCENE_MS); }
    function setPlaying(on) {
      playing = on; stage.classList.toggle("paused", !on);
      playBtn.innerHTML = on ? I_PAUSE : I_PLAY; playBtn.setAttribute("aria-label", on ? "Pause" : "Play");
      if (on) { show(idx); tick(); } else { clearTimeout(timer); clearSfx(); }
      syncAudio();
    }
    function setSound(on) {
      soundOn = on; soundBtn.innerHTML = on ? I_ON : I_OFF;
      if (on) { auInit(); show(idx); }   // restart the scene so effects line up with the music
      syncAudio();
    }
    function toggle() { userPaused = playing; setPlaying(!playing); }

    stage.addEventListener("click", function (e) {
      if (e.target.closest(".pv-bottom") || e.target.closest(".pv-cta") || e.target.closest(".pv-start-wrap")) return;
      toggle();
    });
    stage.addEventListener("keydown", function (e) {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(); }
      if (e.key === "ArrowRight") { show(idx + 1); if (playing) tick(); }
      if (e.key === "ArrowLeft") { show(idx - 1); if (playing) tick(); }
    });
    playBtn.addEventListener("click", toggle);
    soundBtn.addEventListener("click", function () { setSound(!soundOn); if (soundOn && !playing) setPlaying(true); });
    segs.forEach(function (s, k) { s.addEventListener("click", function () { show(k); if (playing) tick(); else setPlaying(true); }); });

    sec.querySelector("#pvStart").addEventListener("click", function () {   // user gesture unlocks audio
      wrap.classList.add("gone"); idx = 0; userPaused = false;
      soundOn = true; soundBtn.innerHTML = I_ON; auInit();
      setPlaying(false); setPlaying(true);
    });
    sec.querySelector("#pvMuted").addEventListener("click", function () { wrap.classList.add("gone"); });
    sec.querySelector(".pv-cta").addEventListener("click", function () { var l = document.getElementById("landingLogin"); if (l) l.click(); });

    stage.addEventListener("pointermove", function (e) {
      var r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      stage.style.setProperty("--mx", x + "px"); stage.style.setProperty("--my", y + "px");
      stage.style.setProperty("--px", (x / r.width - 0.5).toFixed(3)); stage.style.setProperty("--py", (y / r.height - 0.5).toFixed(3));
    }, { passive: true });
    stage.addEventListener("pointerleave", function () { stage.style.setProperty("--px", 0); stage.style.setProperty("--py", 0); });

    soundBtn.innerHTML = I_OFF; show(0); setPlaying(false);
    if (reduce || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(function (en) {
      var v = en[0].isIntersecting;
      if (v && !playing && !userPaused) setPlaying(true);
      if (!v && playing) setPlaying(false);
    }, { threshold: 0.4 }).observe(stage);
  }

  /* ------------------------------------------ site-wide interactive layer */
  var CARDS = ".course-card-new,.stat-card,.feature-card,.pl-mode,.team-card,.guest-card,.gs-card,.roadmap-card,.blog-card,.widget";
  var MAG = ".btn-primary,.btn-ghost,.nav-login-btn,.barn-btn,.pv-cta";
  var RIP = ".btn-primary,.barn-btn,.complete-btn,.pv-cta";
  function up(t, s) { return t && t.closest ? t.closest(s) : null; }

  // cursor light (landing page only)
  var glow = document.createElement("div"); glow.className = "f4g-glow";
  var gx = 0, gy = 0, tx = 0, ty = 0, raf = 0;
  function glowLoop() {
    gx += (tx - gx) * 0.14; gy += (ty - gy) * 0.14;
    glow.style.transform = "translate3d(" + gx + "px," + gy + "px,0)";
    raf = (Math.abs(tx - gx) > 0.5 || Math.abs(ty - gy) > 0.5) ? requestAnimationFrame(glowLoop) : 0;
  }

  if (!reduce) {
    document.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      var lp = document.getElementById("landingPage");
      glow.classList.toggle("on", !!lp && !lp.classList.contains("hidden"));
      tx = e.clientX; ty = e.clientY; if (!raf) raf = requestAnimationFrame(glowLoop);

      var c = up(e.target, CARDS);
      if (c) {
        var r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        c.style.setProperty("--mx", x + "px"); c.style.setProperty("--my", y + "px");
        c.style.setProperty("--rx", ((y / r.height - 0.5) * -7).toFixed(2) + "deg");
        c.style.setProperty("--ry", ((x / r.width - 0.5) * 7).toFixed(2) + "deg");
      }
      var m = up(e.target, MAG);
      if (m) {
        var b = m.getBoundingClientRect();
        m.style.translate = ((e.clientX - (b.left + b.width / 2)) * 0.22).toFixed(1) + "px " + ((e.clientY - (b.top + b.height / 2)) * 0.32).toFixed(1) + "px";
      }
    }, { passive: true });
    document.addEventListener("pointerout", function (e) {
      var c = up(e.target, CARDS);
      if (c && !c.contains(e.relatedTarget)) { c.style.removeProperty("--rx"); c.style.removeProperty("--ry"); }
      var m = up(e.target, MAG);
      if (m && !m.contains(e.relatedTarget)) m.style.translate = "";
    });
  }

  document.addEventListener("click", function (e) {
    var b = up(e.target, RIP);
    if (!b || reduce) return;
    var r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2, d = document.createElement("span");
    d.className = "f4g-ripple";
    d.style.cssText = "width:" + s + "px;height:" + s + "px;left:" + (e.clientX - r.left - s / 2) + "px;top:" + (e.clientY - r.top - s / 2) + "px";
    b.appendChild(d); setTimeout(function () { d.remove(); }, 650);
  });

  // scroll progress
  var bar = document.createElement("div"); bar.className = "f4g-scrollbar";
  window.addEventListener("scroll", function () {
    var h = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = "scaleX(" + (h > 0 ? Math.min(1, window.scrollY / h) : 0) + ")";
  }, { passive: true });

  function ready() {
    document.body.appendChild(bar); document.body.appendChild(glow);
    build();

    // hero parallax
    var hero = document.getElementById("hero");
    if (hero && !reduce) {
      var layers = [[".hero-photo.p1", -26, -20], [".hero-photo.p2", 34, 26], [".hero-badge", -14, -10],
                    [".float-shapes .s1", 30, 22], [".float-shapes .s2", -40, -26], [".float-shapes .s3", 24, 34], [".float-shapes .s4", -20, 16]];
      document.getElementById("landingPage").addEventListener("pointermove", function (e) {
        if (e.pointerType === "touch") return;
        var nx = e.clientX / window.innerWidth - 0.5, ny = e.clientY / window.innerHeight - 0.5;
        layers.forEach(function (l) { var el = document.querySelector("#landingPage " + l[0]); if (el) el.style.translate = (nx * l[1]).toFixed(1) + "px " + (ny * l[2]).toFixed(1) + "px"; });
      }, { passive: true });
    }

    // hero stats count up when they scroll into view
    var nums = [].slice.call(document.querySelectorAll("#landingPage .hs-num"));
    if (nums.length && "IntersectionObserver" in window && !reduce) {
      var io = new IntersectionObserver(function (en) {
        en.forEach(function (x) {
          if (!x.isIntersecting) return; io.unobserve(x.target);
          var el = x.target, m = el.textContent.match(/^(\d+)(.*)$/); if (!m) return;
          var to = +m[1], suf = m[2], t0 = performance.now();
          (function f(n) { var p = Math.min(1, (n - t0) / 1400); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))) + suf; if (p < 1) requestAnimationFrame(f); })(t0);
        });
      }, { threshold: 0.6 });
      nums.forEach(function (n) { io.observe(n); });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready); else ready();
})();
