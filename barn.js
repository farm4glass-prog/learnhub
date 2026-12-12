/* FARM4GLASS — barn.js
   Interactive "Everything inside" barn. Load AFTER showcase.js:
   it swaps out showcase.js's feature tabs and leaves For Chapters alone. */
(function () {
  "use strict";
  function build() {
  const features = document.getElementById("features");
  if (!features || features.querySelector(".bn-wrap")) return;

  const ANIMALS = ["Chick", "Duckling", "Sheep", "Pig", "Bee", "Cow", "Goat"];
  const SOUNDS = ["Cheep!", "Quack!", "Baa!", "Oink!", "Bzz!", "Moo!", "Maa!"];
  const c = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
  const e = (x, y, rx, ry, f) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}"/>`;
  const p = (d, f) => `<path d="${d}" fill="${f}"/>`;
  const eyes = c(18, 22, 2.4, "#0a1a2b") + c(30, 22, 2.4, "#0a1a2b");
  const FACES = [
    c(24, 26, 17, "#ffe066") + p("M20 10q4-9 6 0q5-6 3 2z", "#ffc93c") + eyes + p("M20 27h8l-4 6z", "#f08c00"),
    c(24, 25, 17, "#ffd43b") + eyes + e(24, 31, 11, 5, "#f76707"),
    [[14,14],[24,10],[34,14],[10,25],[38,25],[15,37],[33,37],[24,39]].map(([x, y]) => c(x, y, 9, "#fff")).join("") + e(24, 25, 12, 13, "#495057") + c(19, 22, 2.4, "#fff") + c(29, 22, 2.4, "#fff"),
    p("M8 20l2-15l13 7z", "#f783ac") + p("M40 20l-2-15l-13 7z", "#f783ac") + c(24, 26, 17, "#ffa8c5") + eyes + e(24, 31, 8, 6, "#f06595") + c(21, 31, 1.6, "#862e4c") + c(27, 31, 1.6, "#862e4c"),
    e(10, 18, 8, 11, "#d0ebff") + e(38, 18, 8, 11, "#d0ebff") + c(24, 27, 15, "#fcc419") + p("M11 30h26l-3 5h-20z", "#212529") + p("M19 13l-4-9M29 13l4-9", "none").replace('fill="none"', 'stroke="#212529" stroke-width="2.5"') + eyes,
    e(9, 17, 7, 4, "#495057") + e(39, 17, 7, 4, "#495057") + c(24, 25, 16, "#fff") + p("M10 18q9-12 14 0q-6 9-14 0z", "#343a40") + eyes + e(24, 34, 11, 7, "#ffc9c9"),
    p("M16 14q-12-2-10-12q4 8 14 7z", "#c8862a") + p("M32 14q12-2 10-12q-4 8-14 7z", "#c8862a") + e(9, 23, 8, 4, "#f2c9a0") + e(39, 23, 8, 4, "#f2c9a0") + e(24, 26, 14, 16, "#fdf4e3") + eyes + e(24, 33, 6, 4, "#f2c9a0") + p("M20 41h8l-4 7z", "#e9d8b4")
  ];
  const face = i => `<svg viewBox="0 0 48 48" aria-hidden="true">${FACES[i]}</svg>`;
  const opts = (act, list) => list.map((t, i) =>
    `<button type="button" class="bn-opt" data-act="${act}" data-v="${i}" aria-pressed="false">${t}</button>`).join("");
  const press = btn => btn.parentElement.querySelectorAll("button").forEach(b => {
    b.classList.toggle("on", b === btn); b.setAttribute("aria-pressed", b === btn);
  });
  const say = (root, text) => { root.querySelector(".bn-say").textContent = text; };

  /* Each stall: ui() draws the demo; on() handles taps and returns true once
     the visitor has really tried it (that fills the barn's XP bar). */
  const STALLS = [
    { tab: "Test prep", h: "Test prep that sticks",
      p: "Cluster exam courses for all seven clusters, sorted by the 26-27 exam blueprint, with a video, practice questions, and an article for every unit.",
      ui: () => `<b>Which channel of distribution has no intermediaries?</b><div class="bn-stack">${opts("q", ["Indirect channel", "Direct channel", "Wholesale channel"])}</div>`,
      on(btn, root) {
        press(btn);
        const ok = btn.dataset.v === "1";
        btn.classList.add(ok ? "right" : "wrong");
        say(root, ok ? "Correct. Direct channels go straight from producer to consumer." : "Not quite. Look for the path with no one in the middle.");
        return ok;
      } },
    { tab: "Exams", h: "Sit the whole exam",
      p: "Timed practice exams at District, Association, and ICDC levels, five at each one. Review every miss afterward.",
      ui: () => `<b>Tap a question to answer it. Tap again to flag it.</b><div class="bn-dots">${Array.from({ length: 20 }, (_, i) =>
        `<button type="button" data-act="dot" aria-label="Question ${i + 1}">${i + 1}</button>`).join("")}</div>`,
      on(btn, root) {
        if (btn.classList.contains("fl")) btn.classList.remove("fl");
        else if (btn.classList.contains("on")) { btn.classList.remove("on"); btn.classList.add("fl"); }
        else btn.classList.add("on");
        const a = root.querySelectorAll(".bn-dots .on").length, f = root.querySelectorAll(".bn-dots .fl").length;
        say(root, `${a} answered, ${f} flagged, ${20 - a - f} to go.`);
        return a + f >= 5;
      } },
    { tab: "Roleplays", h: "Roleplays, on the clock",
      p: "4K+ practice roleplays sorted by event and instructional area, so you can drill exactly what costs you points.",
      ui: () => `<b>You are a promotions assistant for a minor league team. Weeknight attendance is half of weekends.</b><div class="bn-clock">10:00</div><button type="button" class="bn-go" data-act="clock">Start prep time</button><div class="bn-stack">${opts("pi", ["Explain the nature of promotion", "Identify the target market", "Describe promotional mix elements"])}</div>`,
      on(btn, root, ctx) {
        if (btn.dataset.act === "clock") {
          let s = 600; clearInterval(ctx.timer); btn.textContent = "Restart";
          const tick = () => { root.querySelector(".bn-clock").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; if (s-- <= 0) clearInterval(ctx.timer); };
          tick(); ctx.timer = setInterval(tick, 1000);
          return false;
        }
        const hit = btn.classList.toggle("right");
        btn.setAttribute("aria-pressed", hit);
        const n = root.querySelectorAll(".bn-opt.right").length;
        say(root, `${n} of 3 performance indicators covered.`);
        return n === 3;
      } },
    { tab: "Written", h: "Written, reviewed by a human",
      p: "Free feedback from an ICDC finalist, plus a checker that catches easy penalty points. Your PDF is read in your browser and never uploaded.",
      ui: () => `<b>Sample entry</b><ul class="bn-checks"><li>Page limit</li><li>Executive Summary</li><li>Bibliography</li></ul><button type="button" class="bn-go" data-act="check">Run the penalty check</button>`,
      on(btn, root) {
        const li = root.querySelectorAll(".bn-checks li");
        if (!btn.dataset.ran) {
          btn.dataset.ran = 1; li[0].className = li[1].className = "pass"; li[2].className = "fail";
          btn.textContent = "Add the bibliography";
          say(root, "One problem: the bibliography is missing.");
          return false;
        }
        li[2].className = "pass"; btn.disabled = true; btn.textContent = "Ready to submit";
        say(root, "All three checks pass."); return true;
      } },
    { tab: "Study plan", h: "A plan built around your date",
      p: "Tell it what you're competing in and when your conference is. It builds the sessions around the time you actually have.",
      ui: () => `<b>How many days a week can you study?</b><div class="bn-row">${opts("days", ["2 days", "3 days", "5 days"])}</div><div class="bn-week">${["M", "T", "W", "T", "F", "S", "S"].map(d => `<span>${d}</span>`).join("")}</div>`,
      on(btn, root) {
        press(btn);
        const on = [[1, 3], [0, 2, 4], [0, 1, 2, 3, 5]][btn.dataset.v];
        root.querySelectorAll(".bn-week span").forEach((s, i) => s.classList.toggle("on", on.includes(i)));
        say(root, `${on.length} sessions a week: watch, study the PIs, then run a roleplay.`);
        return true;
      } },
    { tab: "PI database", h: "Every PI, explained",
      p: "892 performance indicators with study notes, so you know what a judge expects before you walk in.",
      ui: () => `<b>Explain the concept of channels of distribution</b><div class="bn-row">${opts("kpi", ["Explanation", "Judges want", "Common mistake"])}</div>`,
      on(btn, root) {
        press(btn);
        say(root, ["The path a product takes from producer to final consumer, through middlemen or direct.",
          "Name who is involved, then why a business picks that channel: cost, control, reach, or speed.",
          "Listing channel members without saying why the business would choose them."][btn.dataset.v]);
        return true;
      } },
    { tab: "Games", h: "Study without noticing",
      p: "Krillion and daily puzzles built from DECA terms. Five minutes a day keeps the vocabulary fresh.",
      ui: () => `<b>Guess the word: what every competitor farms for.</b><div class="bn-tiles">${"<span></span>".repeat(5)}</div><div class="bn-row">${opts("word", ["BRAND", "SALES", "GLASS"])}</div>`,
      on(btn, root) {
        press(btn);
        const word = ["BRAND", "SALES", "GLASS"][btn.dataset.v];
        root.querySelectorAll(".bn-tiles span").forEach((t, i) => {
          t.textContent = word[i];
          t.className = ""; void t.offsetWidth;
          t.className = word[i] === "GLASS"[i] ? "g" : "GLASS".includes(word[i]) ? "y" : "x";
          t.style.animationDelay = i * 90 + "ms";
        });
        say(root, word === "GLASS" ? "Got it." : "Close. Try another word.");
        return word === "GLASS";
      } },
    { tab: "Levels", h: "Level up your animal",
      p: "Every video, article, and quiz earns XP. Climb seven levels, keep your streak, and spend Farm Tokens in the Farm Closet.",
      ui: () => `<b>Drag to see the climb</b><input type="range" class="bn-range" min="0" max="6" value="0" aria-label="Farm level"><div class="bn-level">Chick</div>`,
      on() { return false; },
      input(el, root) {
        root.querySelector(".bn-level").textContent = ANIMALS[el.value];
        say(root, `Level ${+el.value + 1} of 7`);
        return el.value === "6";
      } },
    { tab: "Speakers", h: "Learn from people who won",
      p: "Recorded talks with ICDC champions and DECA leaders, each with a key takeaways doc.",
      ui: () => `<b>Pick an event area</b><div class="bn-row">${opts("spk", ["Principles", "Team Decision Making", "Corporate Challenges"])}</div>`,
      on(btn, root) {
        press(btn);
        say(root, ["Shrihan Thangam", "Robert Flores and Kyra Zhang", "Shreshta Ramji"][btn.dataset.v]);
        return true;
      } }
  ];

    const wrap = document.createElement("div");
  wrap.className = "bn-wrap";
  wrap.innerHTML = `
    <h2 class="bn-title">Everything inside Farm4Glass.</h2>
    <p class="bn-intro">Walk the barn. Try each stall to grow your chick into a goat.</p>
    <div class="bn-meter"><div class="bn-bar"><i></i></div><span class="bn-status" aria-live="polite"></span></div>
    <div class="bn-layout">
      <div class="bn-stalls">${STALLS.map((s, i) => `<button type="button" class="bn-stall" data-i="${i}">${s.tab}</button>`).join("")}</div>
      <div class="bn-building">
        <div class="bn-roof"><span class="bn-vane" aria-hidden="true"></span><button type="button" class="bn-loft" aria-label="Say hi to your animal"></button><span class="bn-bubble" aria-live="polite"></span></div>
        <div class="bn-inside"></div>
        <div class="bn-floor">${ANIMALS.map((a, i) => `<button type="button" data-say="${SOUNDS[i]}" aria-label="${a}: ${SOUNDS[i]}" style="--d:${i * .35}s">${face(i)}</button>`).join("")}</div>
        <div class="bn-yard" aria-hidden="true"></div>
      </div>
    </div>`;
  features.prepend(wrap);

  // Hide whatever other scripts put in this section (old tabs, slider arrows),
  // now or later. The version roadmap stays.
  const tidy = () => [...features.children].forEach(el => {
    if (el !== wrap && !el.matches(".roadmap-section") && !el.querySelector(".roadmap-section"))
      el.style.setProperty("display", "none", "important");
  });
  tidy();
  new MutationObserver(tidy).observe(features, { childList: true });

  const inside = wrap.querySelector(".bn-inside");
  const stalls = [...wrap.querySelectorAll(".bn-stall")];
  const tried = new Set(), ctx = {};
  let idx = 0, level = 0, hush;
  const loft = wrap.querySelector(".bn-loft"), bubble = wrap.querySelector(".bn-bubble");

  function talk() {
    bubble.textContent = SOUNDS[level];
    bubble.classList.add("show");
    loft.classList.remove("hop"); void loft.offsetWidth; loft.classList.add("hop");
    clearTimeout(hush); hush = setTimeout(() => bubble.classList.remove("show"), 1400);
  }
  loft.addEventListener("click", talk);
  wrap.querySelectorAll(".bn-floor button").forEach(b => b.addEventListener("click", () => {
    b.classList.add("say");
    setTimeout(() => b.classList.remove("say"), 1200);
  }));

  // straw flies when a stall is finished
  function burst() {
    for (let i = 0; i < 28; i++) {
      const s = document.createElement("i");
      s.className = "bn-straw";
      s.style.setProperty("--x", (Math.random() - .5) * 520 + "px");
      s.style.setProperty("--y", (Math.random() - .7) * 320 + "px");
      s.style.setProperty("--r", Math.random() * 720 + "deg");
      inside.appendChild(s);
      setTimeout(() => s.remove(), 1000);
    }
  }

  function meter() {
    const n = tried.size, total = STALLS.length;
    level = Math.floor((n * 6) / total);
    loft.innerHTML = face(level);
    wrap.querySelectorAll(".bn-floor button").forEach((s, i) => {
      s.classList.toggle("got", i <= level); s.classList.toggle("now", i === level);
    });
    wrap.querySelector(".bn-bar i").style.width = (n / total) * 100 + "%";
    wrap.querySelector(".bn-status").textContent = n === total
      ? "Goat status reached. Sign in to do it for real."
      : `${ANIMALS[level]}: ${n} of ${total} stalls tried`;
    stalls.forEach((b, i) => b.classList.toggle("done", tried.has(i)));
    wrap.classList.toggle("goat", n === total);
  }

  function open(i) {
    idx = i; clearInterval(ctx.timer);
    const s = STALLS[i];
    stalls.forEach((b, k) => { b.classList.toggle("active", k === i); b.setAttribute("aria-current", k === i); });
    inside.innerHTML = `
      <div class="bn-doors" aria-hidden="true"><i></i><i></i></div>
      <div class="bn-copy"><h3>${s.h}</h3><p>${s.p}</p></div>
      <div class="bn-demo">${s.ui()}<p class="bn-say" aria-live="polite"></p></div>`;
  }

  const done = ok => { if (ok && !tried.has(idx)) { tried.add(idx); meter(); burst(); talk(); } };
  stalls.forEach(b => b.addEventListener("click", () => open(+b.dataset.i)));
  inside.addEventListener("click", e => {
    const btn = e.target.closest("button[data-act]");
    if (btn) done(STALLS[idx].on(btn, inside, ctx));
  });
  inside.addEventListener("input", e => {
    if (STALLS[idx].input) done(STALLS[idx].input(e.target, inside));
  });

  open(0);
  meter();
  }
  const start = () => setTimeout(build, 0);
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start);
})();
