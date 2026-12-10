/* FARM4GLASS — redesign.js
   Plain script. Load AFTER landing-v3.js (and after slider.js), before script.js.
   Adds: hero touches, "Think you have what it takes?" quiz, GOAT progression,
   guest speaker video cards, roadmap timeline. Does not touch auth or the portal. */
(function () {
  "use strict";
  const land = document.getElementById("landingPage");
  if (!land) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r) => (r || land).querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ====== EDIT ME: guest speaker videos ======
     Titles/speakers weren't available, so cards use generic labels until you fill these in.
     speaker must match one of the four names on the site if you want it shown. */
  const TALKS = [
    { id: "euQy6Z422bs", title: "", speaker: "", area: "" },
    { id: "BNhKDelvgsg", title: "", speaker: "", area: "" },
    { id: "6sAJrMWJOik", title: "", speaker: "", area: "" }
  ];

  function section(id, html) {
    const s = document.createElement("section");
    s.id = id; s.className = "rd-sec"; s.innerHTML = html;
    return s;
  }

  /* ---------------- 1. hero touches ---------------- */
  const hero = $("#hero");
  if (hero) {
    const sub = $(".hero-subtitle", hero);
    if (sub) sub.textContent = "Master your events, sharpen your skills, and climb your way to DECA greatness.";
    const ghost = hero.querySelector('.hero-btns a[href="#features"]');
    if (ghost) ghost.textContent = "Explore Features";
    const scene = $(".f3-scene", hero);
    if (scene) {
      scene.insertAdjacentHTML("beforeend",
        '<div class="rd-chip c1"><b>+25 XP</b><small>lesson done</small></div>' +
        '<div class="rd-chip c2"><b>12 day streak</b><small>keep it going</small></div>' +
        '<div class="rd-chip c3"><b>GOAT</b><small>top level</small></div>');
    }
  }

  /* ---------------- 2. interactive quiz ---------------- */
  const Q = [
    { q: "A brand sells only through its own website, with no wholesalers or retailers involved. Which channel of distribution is this?",
      o: ["Indirect channel", "Direct channel", "Wholesale channel", "Intermediary channel"], a: 1,
      e: "A direct channel goes from producer to consumer with no intermediaries." },
    { q: "A company launches a new gadget at a high price to earn maximum revenue from early adopters, then lowers the price over time. What is this pricing strategy?",
      o: ["Penetration pricing", "Loss-leader pricing", "Price skimming", "Competitive pricing"], a: 2,
      e: "Price skimming starts high to capture early adopters, then drops as demand from them is satisfied." },
    { q: "Which choice best describes a target market?",
      o: ["Every person in a geographic area", "The specific group of customers a business aims its products and marketing at", "Only the business's current employees", "The competitors a business monitors"], a: 1,
      e: "A target market is the specific group of customers a business focuses on serving." },
    { q: "A student gives up a $60 shift to study for an exam. The $60 is an example of what?",
      o: ["Sunk cost", "Opportunity cost", "Fixed cost", "Marginal revenue"], a: 1,
      e: "Opportunity cost is the value of the next-best alternative you give up when you make a choice." },
    { q: "In a SWOT analysis, a new competitor opening nearby is classified as which element?",
      o: ["Strength", "Weakness", "Opportunity", "Threat"], a: 3,
      e: "Strengths and weaknesses are internal. Opportunities and threats are external, and a new competitor is an external threat." }
  ];
  const PER = 10;

  const quiz = section("quiz", `
    <div class="rd-wrap">
      <div class="rd-head"><span class="rd-tag">Try it free</span>
        <h2>Think you have what it takes?</h2>
        <p>Five DECA-style questions. No account needed.</p></div>
      <div class="rd-quiz">
        <div class="rd-card" id="rdQuiz" aria-live="polite"></div>
        <p class="rd-fine">Demo questions written for this preview. They are not from Farm4Glass courses and are not official DECA materials. XP here is for fun and isn't saved.</p>
      </div>
    </div>`);
  const feat = $("#features");
  if (feat) land.insertBefore(quiz, feat); else land.appendChild(quiz);

  const qc = quiz.querySelector("#rdQuiz");
  let qi = 0, xp = 0, right = 0, done = false;

  function renderQ() {
    const q = Q[qi]; done = false;
    qc.innerHTML = `
      <div class="rd-q-top"><span>Question ${qi + 1} of ${Q.length}</span><span class="rd-xp" id="rdXp">${xp} XP</span></div>
      <div class="rd-bar"><i style="width:${(qi / Q.length) * 100}%"></i></div>
      <h3 class="rd-q">${esc(q.q)}</h3>
      <div class="rd-opts">${q.o.map((t, k) => `<button type="button" class="rd-opt" data-k="${k}"><u>${"ABCD"[k]}</u><span>${esc(t)}</span></button>`).join("")}</div>
      <div class="rd-fb" id="rdFb" hidden></div>`;
  }
  function renderEnd() {
    const pct = Math.round((right / Q.length) * 100);
    qc.innerHTML = `
      <div class="rd-end">
        <div class="rd-bar"><i style="width:100%"></i></div>
        <h3>${pct >= 80 ? "Strong run!" : pct >= 60 ? "Solid start." : "Good practice."}</h3>
        <p class="rd-score">${right} of ${Q.length} correct &middot; <b>${xp} XP</b> earned</p>
        <p class="rd-fine" style="margin:6px 0 20px">The real courses explain every answer, save your XP, and level up your animal.</p>
        <div class="rd-btnrow">
          <button type="button" class="btn-primary" data-act="signup">Get Started Free &rarr;</button>
          <button type="button" class="btn-ghost" data-act="replay">Play again</button>
        </div>
      </div>`;
    if (right >= 4 && window.f4gBurst && !calm) {
      const r = qc.getBoundingClientRect();
      window.f4gBurst(r.left + r.width / 2, r.top + 90, 34, 190);
    }
  }
  qc.addEventListener("click", e => {
    const opt = e.target.closest(".rd-opt");
    if (opt && !done) {
      done = true;
      const k = +opt.dataset.k, q = Q[qi], ok = k === q.a;
      qc.querySelectorAll(".rd-opt").forEach((b, i) => {
        b.disabled = true;
        if (i === q.a) b.classList.add("ok");
        else if (i === k) b.classList.add("bad");
        else b.classList.add("dim");
      });
      if (ok) { right++; xp += PER; qc.querySelector("#rdXp").textContent = xp + " XP"; qc.querySelector("#rdXp").classList.add("pop"); }
      const fb = qc.querySelector("#rdFb");
      fb.hidden = false; fb.className = "rd-fb " + (ok ? "good" : "miss");
      fb.innerHTML = `<b>${ok ? "Correct! +" + PER + " XP" : "Not quite."}</b><p>${esc(q.e)}</p>
        <button type="button" class="btn-primary" data-act="next">${qi + 1 === Q.length ? "See results" : "Next question &rarr;"}</button>`;
      if (ok && window.f4gBurstFrom && !calm) window.f4gBurstFrom(opt, 12);
      return;
    }
    const act = e.target.closest("[data-act]");
    if (!act) return;
    if (act.dataset.act === "next") { qi++; qi >= Q.length ? renderEnd() : renderQ(); }
    else if (act.dataset.act === "replay") { qi = 0; xp = 0; right = 0; renderQ(); }
    else if (act.dataset.act === "signup") document.getElementById("landingLogin")?.click();
  });
  renderQ();

  /* ---------------- 3. GOAT progression ---------------- */
  // Real thresholds from the portal (ANIMALS in script.js) and real badge names.
  const LEVELS = [["Chick", 0], ["Duckling", 100], ["Sheep", 250], ["Pig", 500], ["Bee", 900], ["Cow", 1500], ["Goat", 2500]];
  const BADGES = [
    ["First Hay Bale", "Complete your first lesson", null], ["Barn Burner", "Reach a 3-day streak", null],
    ["Monthly Moo", "Earn 500 XP", 500], ["Top Rooster", "Complete 10 lessons", null],
    ["Harvest Hero", "Finish an entire course", null], ["Field Hand", "Complete your first quiz", null],
    ["Ranch Legend", "Earn 1000 XP", 1000], ["Top of the Pasture", "Reach a 7-day streak", null]
  ];
  const prog = section("progression", `
    <div class="rd-wrap">
      <div class="rd-head"><span class="rd-tag">Level up</span>
        <h2>Climb from Chick to Goat.</h2>
        <p>Every video, article, and quiz earns XP. Drag the slider to see how your animal evolves. This preview uses the real levels from the site.</p></div>
      <div class="rd-card rd-prog">
        <div class="rd-prog-top"><div><small>Total XP</small><b id="rdPx">620</b></div><div><small>Your animal</small><b id="rdPn">Pig</b></div><div><small>Next level</small><b id="rdPnext">Bee</b></div></div>
        <div class="rd-bar big"><i id="rdPbar"></i></div>
        <div class="rd-prog-lbl"><span id="rdPl">0 XP</span><span id="rdPr"></span></div>
        <input type="range" id="rdRange" min="0" max="3000" step="10" value="620" aria-label="Preview XP">
        <ol class="rd-lvls">${LEVELS.map(([n, x], i) => `<li data-x="${x}"><u>${i + 1}</u><b>${n}</b><small>${x} XP</small></li>`).join("")}</ol>
        <h4 class="rd-sub">Badges</h4>
        <div class="rd-badges">${BADGES.map(([n, d, x]) => `<div class="rd-badge" ${x ? `data-x="${x}"` : ""}><i></i><b>${n}</b><small>${d}</small></div>`).join("")}</div>
        <p class="rd-fine">Badges with an XP goal respond to the slider. The rest unlock from real activity once you sign up. Daily streaks are tracked on your dashboard.</p>
      </div>
    </div>`);
  const wh = $("#written-help");
  if (wh) land.insertBefore(prog, wh); else land.appendChild(prog);

  const range = prog.querySelector("#rdRange");
  function paintProg() {
    const v = +range.value;
    let idx = 0;
    LEVELS.forEach(([, x], i) => { if (v >= x) idx = i; });
    const cur = LEVELS[idx], nxt = LEVELS[idx + 1];
    prog.querySelector("#rdPx").textContent = v.toLocaleString();
    prog.querySelector("#rdPn").textContent = cur[0];
    prog.querySelector("#rdPnext").textContent = nxt ? nxt[0] : "Maxed out";
    const pct = nxt ? ((v - cur[1]) / (nxt[1] - cur[1])) * 100 : 100;
    prog.querySelector("#rdPbar").style.width = pct + "%";
    prog.querySelector("#rdPl").textContent = cur[0];
    prog.querySelector("#rdPr").textContent = nxt ? `${nxt[1] - v} XP to ${nxt[0]}` : "GOAT status reached";
    prog.querySelectorAll(".rd-lvls li").forEach((li, i) => { li.classList.toggle("done", i < idx); li.classList.toggle("cur", i === idx); });
    prog.querySelectorAll(".rd-badge[data-x]").forEach(b => b.classList.toggle("on", v >= +b.dataset.x));
    range.style.setProperty("--p", (v / 3000) * 100 + "%");
  }
  range.addEventListener("input", paintProg);
  paintProg();

  /* ---------------- 4. guest speakers ---------------- */
  const guests = $("#guests");
  if (guests) {
    const people = [...guests.querySelectorAll(".guest-card")].map(c => ({
      name: c.querySelector("h3")?.textContent.trim() || "", role: c.querySelector(".guest-role")?.textContent.trim() || ""
    }));
    const h2 = $("h2", guests);
    if (h2) h2.textContent = "Learn from DECA competitors who've been where you are.";
    const sub = $(".guests-sub", guests);
    if (sub) sub.textContent = "ICDC champions and DECA leaders who've shared their expertise with our members.";
    const grid = $(".guests-grid", guests);
    if (grid) {
      const talk = (t, i) => {
        const title = t.title || `Guest speaker talk ${i + 1}`;
        return `<article class="rd-vid ${i === 0 ? "feat" : ""}">
          <button type="button" class="rd-vthumb" data-id="${esc(t.id)}" aria-label="Play ${esc(title)}">
            <img src="https://img.youtube.com/vi/${esc(t.id)}/hqdefault.jpg" alt="" loading="lazy" onerror="this.style.display='none'">
            <span class="rd-play"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>
            ${i === 0 ? '<span class="rd-flag">Featured</span>' : ""}
          </button>
          <div class="rd-vbody"><span class="rd-cat">${esc(t.area || "Guest talk")}</span>
            <h3>${esc(title)}</h3>
            ${t.speaker ? `<p>${esc(t.speaker)}</p>` : ""}
            <a href="https://www.youtube.com/watch?v=${esc(t.id)}" target="_blank" rel="noopener">Watch on YouTube &#8599;</a></div>
        </article>`;
      };
      grid.outerHTML = `<div class="rd-vgrid">${TALKS.map(talk).join("")}</div>
        <div class="rd-speakers"><small>Featured speakers</small>${people.map(p => `<span><b>${esc(p.name)}</b> ${esc(p.role)}</span>`).join("")}</div>`;
      guests.addEventListener("click", e => {
        const b = e.target.closest(".rd-vthumb");
        if (!b) return;
        const f = document.createElement("iframe");
        f.src = `https://www.youtube.com/embed/${b.dataset.id}?autoplay=1&rel=0`;
        f.allow = "autoplay; encrypted-media; picture-in-picture"; f.allowFullscreen = true; f.title = "Guest speaker video";
        b.replaceWith(f);
      });
    }
  }

  /* ---------------- 5. roadmap timeline ---------------- */
  const rs = $(".roadmap-in-features");
  if (rs) {
    const cards = [...rs.querySelectorAll(".roadmap-card")].map(c => ({
      v: c.querySelector(".roadmap-version")?.textContent.trim() || "",
      when: c.querySelector(".roadmap-when")?.textContent.trim() || "",
      live: c.classList.contains("live"),
      items: [...c.querySelectorAll(".roadmap-list li")].map(li => {
        const st = li.querySelector("strong"), t = st ? st.textContent.trim() : "";
        return { t, d: li.textContent.replace(t, "").trim() };
      })
    }));
    if (cards.length) {
      const liveN = cards.filter(c => c.live).length;
      let days = null;
      const next = cards.find(c => !c.live);
      if (next && /december\s+30/i.test(next.when)) {
        const d = Math.ceil((new Date(new Date().getFullYear(), 11, 30) - new Date()) / 864e5);
        if (d > 0) days = d;
      }
      const tl = document.createElement("div");
      tl.className = "rd-road";
      tl.innerHTML = `
        <div class="rd-road-prog"><span>${liveN} of ${cards.length} versions live</span>
          <div class="rd-bar"><i style="width:${(liveN / cards.length) * 100}%"></i></div></div>
        <div class="rd-road-grid">${cards.map(c => `
          <div class="rd-stop ${c.live ? "live" : "next"}">
            <div class="rd-node">${c.live ? "&#10003;" : ""}</div>
            <div class="rd-rcard">
              <div class="rd-rhead"><h4>${esc(c.v)}</h4><span class="rd-pill">${esc(c.when)}</span></div>
              ${!c.live && days ? `<div class="rd-count"><b>${days}</b> days to go</div>` : ""}
              <ul>${c.items.map(i => `<li><b>${esc(i.t)}</b>${esc(i.d)}</li>`).join("")}</ul>
            </div>
          </div>`).join("")}</div>`;
      const g = rs.querySelector(".roadmap-grid");
      if (g) g.before(tl); else rs.appendChild(tl);
      rs.classList.add("rd-has-road");
    }
  }

  /* ---------------- reveal on scroll ---------------- */
  const items = land.querySelectorAll(".rd-sec");
  if ("IntersectionObserver" in window && !calm) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("rd-in"); io.unobserve(e.target); } }), { threshold: 0.12 });
    items.forEach(s => io.observe(s));
    if (rs) io.observe(rs);
  } else { items.forEach(s => s.classList.add("rd-in")); }
})();
