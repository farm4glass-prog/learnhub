/* =========================================================================
   FARM4GLASS — PROMO STAGE + INTERACTIVE UI
   Plain script, no dependencies. It builds the promo section itself and
   drops it in right after #hero, so index.html only needs one <script> tag.

   1. Promo stage: autoplays muted when scrolled into view, click to pause,
      click a bar to jump, "Play with sound" restarts it with sound
      (tones are generated in the browser — no audio files).
   2. Card spotlight + tilt on the landing page and in the portal.
   3. Scroll progress bar.
   ========================================================================= */
(function () {
  "use strict";

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------------------------------------------------------- scenes */
  var ANIMALS = ["Chick", "Duckling", "Sheep", "Pig", "Bee", "Cow", "Goat"];
  var FEATURES = ["Courses", "Roleplays", "Practice exams", "KPI database", "Games", "Guest speakers"];

  function confetti() {
    var colors = ["#38bdf8", "#ffffff", "#7dd3fc", "#f59e0b", "#167db5"], out = "";
    for (var i = 0; i < 26; i++) {
      out += '<i style="--x:' + Math.round(Math.random() * 100) + '%;--c:' + colors[i % colors.length] +
             ';--t:' + (Math.random() * 2.2).toFixed(2) + 's"></i>';
    }
    return '<div class="pv-confetti">' + out + "</div>";
  }

  var SCENES = [
    { ms: 3000, html:
      '<h3 class="pv-big"><span class="pv-w" style="--d:.05s">Study DECA.</span>' +
      '<span class="pv-w pv-sky" style="--d:.2s">Actually enjoy it.</span></h3>' +
      '<p class="pv-cap pv-w" style="--d:.5s">Free courses built by competitors who have already won glass.</p>' },
    { ms: 3300, html:
      '<div class="pv-xpnum pv-w">+250 XP</div><div class="pv-bar"><i></i></div>' +
      '<p class="pv-cap pv-w" style="--d:.4s">Every video, quiz, and streak day earns XP you can spend on your animal.</p>' },
    { ms: 3600, html:
      '<h3 class="pv-big"><span class="pv-w">Level up.</span></h3><div class="pv-ladder">' +
      ANIMALS.map(function (a, i) { return '<div class="pv-step" style="--i:' + i + '">' + a + "</div>"; }).join("") +
      "</div>" },
    { ms: 3600, html:
      '<h3 class="pv-big"><span class="pv-w">Everything in one barn.</span></h3><div class="pv-chips">' +
      FEATURES.map(function (f, i) { return '<div class="pv-chip" style="--i:' + i + '">' + f + "</div>"; }).join("") +
      "</div>" },
    { ms: 4200, html: confetti() +
      '<h3 class="pv-big"><span class="pv-w">Go get the glass.</span></h3>' +
      '<button class="pv-cta pv-w" style="--d:.4s" type="button">Start free with Google</button>' }
  ];

  /* ----------------------------------------------------------- build + mount */
  function build() {
    var host = document.getElementById("hero");
    if (!host || document.getElementById("promo")) return;

    var sec = document.createElement("section");
    sec.id = "promo";
    sec.setAttribute("aria-label", "Farm4Glass overview");
    sec.innerHTML =
      '<div class="pv-head"><h2>See Farm4Glass in 20 seconds.</h2>' +
      "<p>Tap the stage to pause. Tap a bar to jump to a scene.</p></div>" +
      '<div class="pv-stage" id="pvStage" tabindex="0" aria-label="Promo video, press space to pause">' +
        '<div class="pv-top"><span>Farm4Glass</span><span class="pv-count" id="pvCount">1 / ' + SCENES.length + "</span></div>" +
        SCENES.map(function (s) { return '<div class="pv-scene">' + s.html + "</div>"; }).join("") +
        '<div class="pv-bottom">' +
          '<div class="pv-segs">' + SCENES.map(function (s, i) {
            return '<button class="pv-seg" type="button" aria-label="Go to scene ' + (i + 1) + '"><b></b></button>';
          }).join("") + "</div>" +
          '<button class="pv-btn" id="pvPlay" type="button" aria-label="Pause"></button>' +
          '<button class="pv-btn sound" id="pvSound" type="button">' +
            '<svg viewBox="0 0 24 24"><path d="M3 10v4h4l5 4V6L7 10H3zm13.5 2a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/></svg>' +
            '<span>Play with sound</span></button>' +
        "</div></div>";
    host.insertAdjacentElement("afterend", sec);
    wire(sec);
  }

  /* ------------------------------------------------------------------ player */
  function wire(sec) {
    var stage = sec.querySelector("#pvStage");
    var scenes = [].slice.call(stage.querySelectorAll(".pv-scene"));
    var segs = [].slice.call(stage.querySelectorAll(".pv-seg"));
    var playBtn = sec.querySelector("#pvPlay");
    var soundBtn = sec.querySelector("#pvSound");
    var count = sec.querySelector("#pvCount");
    var N = SCENES.length, idx = 0, timer = null, playing = false, sound = false, visible = false, actx = null;

    var ICON_PAUSE = '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
    var ICON_PLAY  = '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>';

    function tone(freq, when, dur, gain) {
      var o = actx.createOscillator(), g = actx.createGain();
      o.type = "triangle"; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, actx.currentTime + when);
      g.gain.exponentialRampToValueAtTime(gain, actx.currentTime + when + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + when + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(actx.currentTime + when); o.stop(actx.currentTime + when + dur + 0.05);
    }
    function blip(i) {
      if (!sound) return;
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        if (actx.state === "suspended") actx.resume();
        var notes = [523.25, 587.33, 659.25, 783.99];
        if (i === N - 1) { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, k) { tone(f, k * 0.09, 0.9, 0.09); }); }
        else { tone(notes[i % 4], 0, 0.45, 0.11); tone(notes[i % 4] * 2, 0.08, 0.3, 0.04); }
      } catch (e) { /* audio unavailable */ }
    }

    function show(i) {
      idx = (i + N) % N;
      scenes.forEach(function (s, k) { s.classList.toggle("on", k === idx); });
      segs.forEach(function (s, k) {
        s.classList.remove("active"); s.classList.toggle("done", k < idx);
        if (k === idx) { void s.offsetWidth; s.style.setProperty("--dur", SCENES[idx].ms + "ms"); s.classList.add("active"); }
      });
      count.textContent = (idx + 1) + " / " + N;
      blip(idx);
    }
    function tick() {
      clearTimeout(timer);
      if (!playing) return;
      timer = setTimeout(function () { show(idx + 1); tick(); }, SCENES[idx].ms);
    }
    function setPlaying(on) {
      playing = on;
      stage.classList.toggle("paused", !on);
      playBtn.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
      playBtn.setAttribute("aria-label", on ? "Pause" : "Play");
      if (on) { show(idx); tick(); } else clearTimeout(timer);
    }
    // Resuming restarts the current scene so its bar and animation line up.
    function toggle() { setPlaying(!playing); }

    stage.addEventListener("click", function (e) {
      if (e.target.closest(".pv-bottom") || e.target.closest(".pv-cta")) return;
      toggle();
    });
    stage.addEventListener("keydown", function (e) {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(); }
      if (e.key === "ArrowRight") { show(idx + 1); if (playing) tick(); }
      if (e.key === "ArrowLeft") { show(idx - 1); if (playing) tick(); }
    });
    playBtn.addEventListener("click", toggle);
    segs.forEach(function (s, k) {
      s.addEventListener("click", function () { show(k); if (playing) tick(); else setPlaying(true); });
    });
    soundBtn.addEventListener("click", function () {
      sound = !sound;
      soundBtn.classList.toggle("on", sound);
      soundBtn.querySelector("span").textContent = sound ? "Sound on" : "Play with sound";
      if (sound) { idx = 0; setPlaying(true); }   // user gesture unlocks audio and restarts from the top
    });
    sec.querySelector(".pv-cta").addEventListener("click", function () {
      var login = document.getElementById("landingLogin");
      if (login) login.click();
    });

    stage.addEventListener("pointermove", function (e) {
      var r = stage.getBoundingClientRect();
      stage.style.setProperty("--mx", (e.clientX - r.left) + "px");
      stage.style.setProperty("--my", (e.clientY - r.top) + "px");
    }, { passive: true });

    // Start when it scrolls into view, pause when it leaves. Reduced-motion
    // visitors get scene one, still, and can step through on purpose.
    show(0);
    setPlaying(false);
    if (reduce || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(function (entries) {
      var v = entries[0].isIntersecting;
      if (v && !visible && !playing && !stage.dataset.userPaused) { visible = true; setPlaying(true); }
      if (!v && playing) { visible = false; setPlaying(false); }
    }, { threshold: 0.45 }).observe(stage);
    playBtn.addEventListener("click", function () { stage.dataset.userPaused = playing ? "" : "1"; });
    stage.addEventListener("click", function () { stage.dataset.userPaused = playing ? "" : "1"; });
  }

  /* ------------------------------------------- card spotlight + tilt (all pages) */
  var CARDS = ".course-card-new,.stat-card,.feature-card,.pl-mode,.team-card,.guest-card,.gs-card,.roadmap-card,.blog-card,.widget";
  function cardOf(t) { return t && t.closest ? t.closest(CARDS) : null; }

  if (!reduce) {
    document.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      var c = cardOf(e.target);
      if (!c) return;
      var r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      c.style.setProperty("--mx", x + "px");
      c.style.setProperty("--my", y + "px");
      c.style.setProperty("--rx", ((y / r.height - 0.5) * -4).toFixed(2) + "deg");
      c.style.setProperty("--ry", ((x / r.width - 0.5) * 4).toFixed(2) + "deg");
    }, { passive: true });
    document.addEventListener("pointerout", function (e) {
      var c = cardOf(e.target);
      if (c && !c.contains(e.relatedTarget)) { c.style.removeProperty("--rx"); c.style.removeProperty("--ry"); }
    });
  }

  /* ------------------------------------------------------ scroll progress bar */
  var bar = document.createElement("div");
  bar.className = "f4g-scrollbar";
  document.addEventListener("DOMContentLoaded", function () { document.body.appendChild(bar); });
  window.addEventListener("scroll", function () {
    var h = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = "scaleX(" + (h > 0 ? Math.min(1, window.scrollY / h) : 0) + ")";
  }, { passive: true });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
})();
