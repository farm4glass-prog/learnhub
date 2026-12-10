/* FARM4GLASS — showcase.js
   1) Replaces the "Everything in one barn" feature story with a tabbed showcase:d
      pill tabs, a big numbered headline, checklist, and a tilted glass mockup.
   2) Adds a "For Chapters" tab (#chapters) next to Team, built from the
      partnership guide.
   Plain script, no dependencies. Load it AFTER promo.js and BEFORE script.js. */
(function () {
  "use strict";

  const land = document.getElementById("landingPage");
  if (!land) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const GUIDE_URL = "https://drive.google.com/file/d/1bkQiOE7L5zvj6irWefMpPBPjuicVSk-G/view?usp=sharing";
  const MAIL = "mailto:farm4glass@gmail.com?subject=Farm4Glass%20Partnership";

  /* ====================================================================== */
  /*  1. FEATURE SHOWCASE                                                    */
  /* ====================================================================== */

  const dots = n => Array.from({ length: n }, (_, i) =>
    `<i class="${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 17].includes(i) ? "d" : i === 13 ? "cur" : i === 16 ? "fl" : ""}"></i>`).join("");

  const FEATURES = [
    {
      tab: "Test prep", eyebrow: "Test prep",
      h: "Test prep that sticks",
      p: "Cluster exam courses sorted by the 26-27 exam blueprint, with a video, practice questions, and an article for every unit.",
      bullets: [
        "Practice questions for every instructional area, with an explanation of each answer.",
        "Courses for all seven clusters, from Marketing to Personal Financial Literacy.",
        "Your scores save, so you can see which units to redo first."
      ],
      mock: `
        <div class="scm-top"><h5>Practice questions</h5><span>Marketing · Question 3 of 10</span></div>
        <div class="scm-prog"><i style="--w:30%"></i></div>
        <div class="scm-card">
          <div class="scm-tag">Channel Management</div>
          <div class="scm-q">Which channel of distribution has no intermediaries?</div>
          <div class="scm-opt" style="--i:0"><u>A</u>Indirect channel</div>
          <div class="scm-opt ok" style="--i:1"><u>B</u>Direct channel</div>
          <div class="scm-opt" style="--i:2"><u>C</u>Wholesale channel</div>
          <div class="scm-opt" style="--i:3"><u>D</u>Brand image</div>
          <div class="scm-exp">Direct channels go straight from the producer to the consumer, with no wholesaler or retailer in between.</div>
        </div>
        <div class="scm-next">Next question &rarr;</div>`
    },
    {
      tab: "Exams", eyebrow: "Practice exams",
      h: "Sit the whole exam",
      p: "Timed practice exams for your cluster, split into District, Association, and ICDC levels.",
      bullets: [
        "Pick your cluster, then your level. Five exams at each one.",
        "Or build a timed exam from any course's practice questions.",
        "Review every answer afterward and reopen the unit behind each miss."
      ],
      mock: `
        <div class="scm-top"><h5>Practice exam</h5><span>Marketing · District · Exam 3</span></div>
        <div class="scm-timer"><b>41:27</b><span>time left</span></div>
        <div class="scm-dots">${dots(25)}</div>
        <div class="scm-legend"><span><i class="d"></i>Answered</span><span><i class="fl"></i>Flagged</span><span><i></i>Left</span></div>
        <div class="scm-foot"><b>16 answered</b> · 9 to go<em>Submit exam</em></div>`
    },
    {
      tab: "Roleplays", eyebrow: "Roleplays",
      h: "Roleplays, on the clock",
      p: "4K+ practice roleplays sorted by event and instructional area, so you can drill exactly what costs you points.",
      bullets: [
        "Find yours by event: Principles, Individual Series, Team Decision Making, and more.",
        "Ten practice roleplays in every instructional area.",
        "Video walkthroughs for events that have a course."
      ],
      mock: `
        <div class="scm-top"><h5>Practice roleplay</h5><span>Retail Merchandising Series</span></div>
        <div class="scm-card">
          <div class="scm-tag">Promotion</div>
          <div class="scm-q">You are a promotions assistant for a minor league baseball team. Weeknight attendance is half of weekends.</div>
          <div class="scm-rp-pis">
            <div style="--i:0"><s></s>Explain the nature of promotion</div>
            <div style="--i:1"><s></s>Identify the target market</div>
            <div style="--i:2"><s></s>Describe promotional mix elements</div>
          </div>
        </div>
        <div class="scm-pillrow"><span class="scm-pill">10:00 prep</span><span class="scm-pill alt">10:00 with the judge</span></div>`
    },
    {
      tab: "Written", eyebrow: "Written events",
      h: "Written, reviewed by a human",
      p: "Free feedback from an ICDC finalist, plus a checker that catches the easy penalty points before you submit.",
      bullets: [
        "Submit your written from your dashboard and get feedback by email.",
        "Check page limit and required sections against your event's rubric.",
        "Your PDF is read in your browser and never uploaded."
      ],
      mock: `
        <div class="scm-top"><h5>Executive Summary</h5><span>Written event</span></div>
        <div class="scm-doc">
          <div class="scm-lines"><i style="--w:100%"></i><i style="--w:92%"></i><i class="hl" style="--w:76%"></i><i style="--w:96%"></i><i style="--w:58%"></i></div>
          <div class="scm-note"><b>H</b><div>Great hook. Add your budget here.<small>Free human feedback</small></div></div>
        </div>
        <div class="scm-checks">
          <div class="pass"><s></s>Page limit<em>17 of 20 pages</em></div>
          <div class="pass"><s></s>Executive Summary<em>Found on page 2</em></div>
          <div class="fail"><s></s>Bibliography<em>Not found</em></div>
        </div>`
    },
    {
      tab: "Study plan", eyebrow: "Study planner",
      h: "A plan built around your date",
      p: "Tell it what you're competing in and when your conference is. It builds the sessions around the time you actually have.",
      bullets: [
        "Choose roleplay, cluster exam, or written event.",
        "Set your conference date and study days per week.",
        "Each session links straight to the unit, the PIs, and the practice."
      ],
      mock: `
        <div class="scm-top"><h5>Study planner</h5><span>43 days until conference</span></div>
        <div class="scm-modes"><span class="on">My Roleplay</span><span>Cluster Exam</span><span>Prepared Event</span></div>
        <div class="scm-sessions">
          <div style="--i:0"><b>1</b><div>Channel Management<small>Watch · Study 4 PIs · Run a roleplay</small></div><em>Dec 14</em></div>
          <div style="--i:1"><b>2</b><div>Pricing<small>Watch · Study 4 PIs · Run a roleplay</small></div><em>Dec 17</em></div>
          <div style="--i:2"><b>3</b><div>Promotion<small>Watch · Study 4 PIs · Run a roleplay</small></div><em>Dec 20</em></div>
          <div class="fin" style="--i:3"><b>&#10003;</b><div>Timed dress rehearsal<small>The day before</small></div><em>Jan 26</em></div>
        </div>`
    },
    {
      tab: "PI database", eyebrow: "KPI database",
      h: "Every PI, explained",
      p: "892 performance indicators with study notes, so you know what a judge expects before you walk in.",
      bullets: [
        "Explanation, real-world example, judge expectations, common mistakes, and a sample answer.",
        "Search by cluster or instructional area.",
        "Bookmark the ones you're shaky on and come back to them."
      ],
      mock: `
        <div class="scm-top"><h5>KPI database</h5><span>892 performance indicators</span></div>
        <div class="scm-card">
          <div class="scm-tag">Marketing · Channel Management</div>
          <div class="scm-q">Explain the concept of channels of distribution</div>
          <div class="scm-tabs"><span class="on">Explanation</span><span>Judges want</span><span>Mistakes</span><span>Sample</span></div>
          <div class="scm-copy">A channel of distribution is the path a product takes from producer to final consumer. It can run through wholesalers, agents, and retailers, or go direct with no intermediaries at all.</div>
          <div class="scm-copy dim"><b>Judge expectations</b>Name who is involved, then explain why a business would pick that channel: cost, control, reach, or speed.</div>
        </div>`
    },
    {
      tab: "Games", eyebrow: "Play Center",
      h: "Study without noticing",
      p: "Krillion and daily puzzles built from DECA terms. Five minutes a day keeps the vocabulary fresh.",
      bullets: [
        "Krillion: guess what other DECA students said. Rare answers score more.",
        "Word Guess, Cluster Connections, Hidden Terms, and Buzz Words.",
        "Streaks that give you a reason to come back tomorrow."
      ],
      mock: `
        <div class="scm-top"><h5>Play Center</h5><span>Word Guess · Daily</span></div>
        <div class="scm-games">
          <div class="scm-tiles">
            ${[["B", "x"], ["R", "x"], ["A", "g"], ["N", "x"], ["D", "x"],
               ["S", "y"], ["A", "y"], ["L", "y"], ["E", "x"], ["S", "g"],
               ["G", "g"], ["L", "g"], ["A", "g"], ["S", "g"], ["S", "g"]]
              .map(([c, k], i) => `<span class="${k}" style="--i:${i}">${c}</span>`).join("")}
          </div>
          <div class="scm-glist">
            <div class="on">Word Guess</div><div>Cluster Connections</div><div>Hidden Terms</div><div>Buzz Words</div><div>Krillion</div>
          </div>
        </div>`
    },
    {
      tab: "Levels", eyebrow: "XP and levels",
      h: "Level up your animal",
      p: "Every video, article, and quiz earns XP. Study enough and your animal evolves.",
      bullets: [
        "Seven levels, from Chick all the way to Goat.",
        "Daily streaks, badges, and a leaderboard your chapter can compete on.",
        "Spend Farm Tokens dressing up your animal in the Farm Closet."
      ],
      mock: `
        <div class="scm-top"><h5>Your barn</h5><span>Level 6 · Cow</span></div>
        <div class="scm-hero"><div><b>1,860</b><small>Total XP</small></div><div><b>12</b><small>Day streak</small></div><div><b>38</b><small>Lessons</small></div></div>
        <div class="scm-xp"><i style="--w:72%"></i></div>
        <div class="scm-xp-lbl"><span>1,860 XP</span><span>640 XP to evolve</span></div>
        <div class="scm-track">
          ${["Chick", "Duckling", "Sheep", "Pig", "Bee", "Cow", "Goat"].map((a, i) =>
            `<div class="${i < 5 ? "done" : i === 5 ? "cur" : ""}" style="--i:${i}"><u>${i + 1}</u><small>${a}</small></div>`).join("")}
        </div>`
    },
    {
      tab: "Speakers", eyebrow: "Guest speakers",
      h: "Learn from people who won",
      p: "Recorded talks with ICDC champions and finalists competing in your exact event area.",
      bullets: [
        "Filter talks by event area.",
        "Every talk comes with a key takeaways doc.",
        "Watch right inside the site, no tab switching."
      ],
      mock: `
        <div class="scm-top"><h5>Guest speakers</h5><span>All areas</span></div>
        <div class="scm-video"><span class="scm-play"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span></div>
        <div class="scm-speaker"><b>ICDC champion</b><small>Principles Events</small></div>
        <div class="scm-pillrow"><span class="scm-pill">Watch the talk</span><span class="scm-pill gold">Key takeaways</span></div>`
    }
  ];

  const MASCOT = `
    <svg class="sc-mascot" viewBox="0 0 220 260" aria-hidden="true">
      <g class="sc-arm"><path d="M150 188 q26-8 24-52" stroke="#1e3a5f" stroke-width="22" stroke-linecap="round" fill="none"/></g>
      <path d="M44 260 V198 c0-32 24-52 56-52 s56 20 56 52 V260z" fill="#1e3a5f"/>
      <path d="M86 150 L100 190 L114 150z" fill="#fff"/>
      <path d="M96 158 h8 l3 24 -7 9 -7-9z" fill="#e0483f"/>
      <circle cx="132" cy="196" r="9" fill="#f5b820"/><circle cx="132" cy="196" r="4" fill="#fff3c4"/>
      <path d="M72 62 C52 28 24 26 20 40 C32 40 50 52 62 76z" fill="#c8862a"/>
      <path d="M128 62 C148 28 176 26 180 40 C168 40 150 52 138 76z" fill="#c8862a"/>
      <ellipse cx="54" cy="98" rx="14" ry="8" transform="rotate(-24 54 98)" fill="#f2c9a0"/>
      <ellipse cx="146" cy="98" rx="14" ry="8" transform="rotate(24 146 98)" fill="#f2c9a0"/>
      <ellipse cx="100" cy="96" rx="48" ry="46" fill="#fdf4e3"/>
      <path d="M74 90 q9-12 18 0" stroke="#0a1a2b" stroke-width="5.5" fill="none" stroke-linecap="round"/>
      <path d="M108 90 q9-12 18 0" stroke="#0a1a2b" stroke-width="5.5" fill="none" stroke-linecap="round"/>
      <circle cx="68" cy="108" r="8" fill="#f7b3b3" opacity=".8"/><circle cx="132" cy="108" r="8" fill="#f7b3b3" opacity=".8"/>
      <path d="M82 108 q18 26 36 0z" fill="#8c2f39"/><path d="M92 118 q8 7 16 0 q-8-4-16 0z" fill="#ef7f8e"/>
      <path d="M92 138 q8 24 16 0z" fill="#fdf4e3" stroke="#e5d4b3" stroke-width="2"/>
      <g class="sc-trophy">
        <path d="M156 38 h38 v24 a19 19 0 0 1 -38 0z" fill="#f5b820"/>
        <path d="M156 46 h-10 q0 18 14 20 M194 46 h10 q0 18 -14 20" fill="none" stroke="#e39f0b" stroke-width="5" stroke-linecap="round"/>
        <rect x="170" y="80" width="10" height="20" fill="#e39f0b"/>
        <rect x="160" y="100" width="30" height="10" rx="3" fill="#c98708"/>
        <path d="M168 50 q4-8 12-8" stroke="#fff3c4" stroke-width="4" fill="none" stroke-linecap="round"/>
        <text x="175" y="68" text-anchor="middle" font-family="Montserrat,sans-serif" font-weight="900" font-size="15" fill="#fff">1st</text>
      </g>
      <circle cx="175" cy="122" r="12" fill="#fdf4e3"/>
    </svg>`;

  const features = document.getElementById("features");
  if (features) {
    const head = features.querySelector(".section-head");
    const old = features.querySelector(".f4p-story, .features-grid");
    const wrap = document.createElement("div");
    wrap.className = "sc-wrap";
    wrap.innerHTML = `
      <h2 class="sc-title">Everything inside Farm4Glass<span class="sc-dot">.</span></h2>
      <div class="sc-pills" role="tablist" aria-label="Features">
        ${FEATURES.map((f, i) => `<button class="sc-pill" role="tab" type="button" data-i="${i}">${f.tab}</button>`).join("")}
      </div>
      <div class="sc-panel" id="scPanel" aria-live="polite"></div>`;

    if (head) head.remove();
    if (old) old.replaceWith(wrap);
    else features.prepend(wrap);

    const panel = wrap.querySelector("#scPanel");
    const pills = [...wrap.querySelectorAll(".sc-pill")];
    const pad = n => String(n).padStart(2, "0");
    let idx = 0, timer = null, stopped = false, inView = false;

    function render(i, animate) {
      idx = (i + FEATURES.length) % FEATURES.length;
      const f = FEATURES[idx];
      pills.forEach((p, k) => {
        p.classList.toggle("active", k === idx);
        p.setAttribute("aria-selected", k === idx ? "true" : "false");
      });
      panel.classList.remove("enter");
      panel.innerHTML = `
        <div class="sc-copy">
          <div class="sc-eyebrow">${pad(idx + 1)} / ${pad(FEATURES.length)} <i>&middot;</i> <b>${f.eyebrow.toUpperCase()}</b></div>
          <h3 class="sc-h">${f.h}<span class="sc-dot">.</span></h3>
          <p class="sc-desc">${f.p}</p>
          <ul class="sc-list">${f.bullets.map(b => `<li>${b}</li>`).join("")}</ul>
        </div>
        <div class="sc-stage">
          <div class="sc-device">${f.mock}</div>
          ${MASCOT}
        </div>`;
      if (animate && !calm) { void panel.offsetWidth; panel.classList.add("enter"); }
      else panel.classList.add("enter", "still");
      // keep the active pill visible in the scrolling row on phones
      const a = pills[idx];
      if (a && a.parentElement.scrollWidth > a.parentElement.clientWidth) {
        a.parentElement.scrollTo({ left: a.offsetLeft - 20, behavior: calm ? "auto" : "smooth" });
      }
    }

    function stop() { stopped = true; clearInterval(timer); }
    function startAuto() {
      clearInterval(timer);
      if (calm || stopped) return;
      timer = setInterval(() => { if (inView && !document.hidden) render(idx + 1, true); }, 9000);
    }

    pills.forEach(p => p.addEventListener("click", () => { stop(); render(+p.dataset.i, true); }));
    wrap.querySelector(".sc-pills").addEventListener("keydown", e => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      stop();
      render(idx + (e.key === "ArrowRight" ? 1 : -1), true);
      pills[idx].focus();
    });

    // 3D tilt that follows the pointer
    panel.addEventListener("pointermove", e => {
      if (calm || e.pointerType === "touch") return;
      const s = e.target.closest(".sc-stage");
      if (!s) return;
      const r = s.getBoundingClientRect();
      s.style.setProperty("--ry", (-9 + ((e.clientX - r.left) / r.width - .5) * 8).toFixed(2) + "deg");
      s.style.setProperty("--rx", (5 - ((e.clientY - r.top) / r.height - .5) * 6).toFixed(2) + "deg");
    }, { passive: true });
    panel.addEventListener("pointerout", e => {
      const s = e.target.closest(".sc-stage");
      if (s && !s.contains(e.relatedTarget)) { s.style.removeProperty("--ry"); s.style.removeProperty("--rx"); }
    });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(en => { inView = en[0].isIntersecting; }, { threshold: 0.3 }).observe(panel);
    } else inView = true;

    render(0, false);
    startAuto();
  }

  /* ====================================================================== */
  /*  2. FOR CHAPTERS TAB                                                    */
  /* ====================================================================== */

  const tick = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const WHY_MEMBERS = [
    "Prep that costs nothing, so cost stops being the reason someone shows up unprepared.",
    "Late joiners can catch up on their own instead of waiting for an officer to tutor them.",
    "A clear answer to \"how do I study for this?\" that isn't \"read the sample exam.\"",
    "Progress they can see, which is usually what keeps first-years from quitting in December."
  ];
  const WHY_OFFICERS = [
    "A ready-made study resource, so you stop building review slides at 11pm.",
    "Something new to announce at a meeting when attendance starts sliding.",
    "Promo assets we make for you: a slide, a graphic, and a message to paste in your group chat.",
    "A direct line to us for content requests for your cluster or your competitors."
  ];

  const TIERS = [
    { name: "Chapter", sub: "One school chapter", items: ["Chapter link and sign-up tracking", "Promo pack: slide, graphic, caption", "Your chapter on our partners page", "Monthly recap of member activity"], ask: "Announce it once a semester and post it in your chapter group chat (or wherever you communicate)." },
    { name: "District", sub: "A whole district", items: ["Everything in Chapter", "District-wide leaderboard", "A study session we co-run before districts", "Content requests get priority"], ask: "Share it in your district channels for members to use. We can create marketing materials for you." },
    { name: "Association", sub: "First chapters in", items: ["Everything in District", "Early access to new features", "Your feedback shapes what we build next", "Founding partner badge on the site"], ask: "Share it in your association channels for members to use. We can create marketing materials for you." }
  ];

  const INCLUDED = [
    ["Full site access", "Every course, quiz, planner, and tool. Nothing is held back for paying chapters, because there are none."],
    ["Promo assets", "Sized for a meeting slide, an Instagram post, and a group chat message. Ready to send."],
    ["Setup help", "We walk your officer team through it on one short call so you can explain it to members."],
    ["A person, not a form", "You text or email us and a founder answers. No support ticket."],
    ["Monthly recap", "Sign-ups, activity, and your top members, sent to whoever owns this on your team."],
    ["Feedback", "You are welcome to tell us what's broken or missing at any time."]
  ];

  const STEPS = [
    ["Reach out", "Email us that your chapter, district, or association is interested. Tell us roughly how many members you have and what your competitors struggle with most."],
    ["Quick call", "Fifteen minutes with your officer team. We show you the site, you tell us what your chapter needs."],
    ["We set you up", "You get your chapter link, the promo pack, and a slide you can drop straight into your next meeting deck."],
    ["Announce it", "Share it with your organization."],
    ["We check in", "Once a month we send you sign-ups, activity, and your top members. You send us what to fix."]
  ];

  const FAQ = [
    ["Is it actually free, or free for now?", "Free. There is no premium tier planned and no paywall sitting behind a feature."],
    ["Is Farm4Glass affiliated with DECA Inc.?", "No. We are a student-built study site. We are not affiliated with, endorsed by, or run by DECA Inc., and our content follows the published guide but is written by us."],
    ["Do members need an account?", "Yes, but it is one click with a Google sign-in. The account is what saves progress, XP, and streaks, so members can pick up where they left off."],
    ["Does our advisor have to approve anything?", "Nothing to sign and no money involved, so most chapters just tell their advisor what it is. We can send a short blurb you can forward if that helps."],
    ["What if our chapter competes in clusters you haven't built yet?", "Tell us which ones. Partner chapters get to jump the line on content requests, and cluster requests are the main thing driving what we build next."],
    ["How much work is this for our officer team?", "One announcement at the start, one post, and a reply to our monthly recap email if you want something changed. Nobody is running a program here."],
    ["What do you get out of this?", "Members using it and telling us what is wrong with it. That is the whole return. A study site nobody opens does not get better."]
  ];

  const footer = land.querySelector(".landing-footer");
  const sec = document.createElement("section");
  sec.id = "chapters";
  sec.className = "ch-section";
  sec.innerHTML = `
    <div class="ch-inner">
      <header class="ch-hero">
        <div class="section-tag">For chapters</div>
        <h2 class="sc-title">Free prep for your whole chapter<span class="sc-dot">.</span></h2>
        <p class="ch-lede">Farm4Glass is a free DECA study site built by DECA competitors. We partner with chapters, districts, and associations so every member gets the prep, and every officer team gets a break from building review slides at 11pm.</p>
        <div class="ch-btns">
          <a class="btn-primary" href="${MAIL}">Email us</a>
          <a class="btn-ghost" href="${GUIDE_URL}" target="_blank" rel="noopener">Read the partnership guide</a>
        </div>
        <div class="ch-stats">
          <div><b>$0</b><span>Cost to members and to your chapter. No trial, no premium tier.</span></div>
          <div><b>5</b><span>Student co-founders who are also active DECA competitors.</span></div>
          <div><b>26&ndash;27</b><span>Everything written to this year's guide, PIs and rubrics included.</span></div>
        </div>
      </header>

      <div class="ch-block">
        <h3 class="ch-h">Why partner?</h3>
        <div class="ch-why">
          <div class="ch-card"><h4>For your members</h4><ul class="ch-ticks">${WHY_MEMBERS.map(t => `<li>${tick}${t}</li>`).join("")}</ul></div>
          <div class="ch-card"><h4>For your officer team</h4><ul class="ch-ticks">${WHY_OFFICERS.map(t => `<li>${tick}${t}</li>`).join("")}</ul></div>
        </div>
        <div class="ch-us"><h4>And honestly, for us</h4><p>More chapters using it means more feedback, and feedback is how the site gets better. Partner chapters tell us what is confusing, what is missing, and what their competitors actually need before state. That is the whole trade: we build, you use it, you tell us what to fix.</p></div>
      </div>

      <div class="ch-cost"><span>What it costs your chapter</span><b>Nothing.</b><p>No fee, no fundraiser, no contract. We are not selling anything and there is nothing to sign your members up for.</p></div>

      <div class="ch-block">
        <h3 class="ch-h">Pick your level</h3>
        <div class="ch-tiers">
          ${TIERS.map(t => `
            <div class="ch-tier">
              <div class="ch-tier-head"><h4>${t.name}</h4><span>${t.sub}</span></div>
              <ul class="ch-ticks">${t.items.map(i => `<li>${tick}${i}</li>`).join("")}</ul>
              <div class="ch-ask"><b>What we ask</b>${t.ask}</div>
            </div>`).join("")}
        </div>
      </div>

      <div class="ch-block">
        <h3 class="ch-h">Every level includes</h3>
        <div class="ch-inc">${INCLUDED.map(([a, b]) => `<div><h5>${a}</h5><p>${b}</p></div>`).join("")}</div>
      </div>

      <div class="ch-block">
        <h3 class="ch-h">How it works</h3>
        <ol class="ch-steps">${STEPS.map(([a, b], i) => `<li style="--i:${i}"><span>${i + 1}</span><div><h4>${a}</h4><p>${b}</p></div></li>`).join("")}</ol>
        <p class="ch-only"><b>The only thing we need from you:</b> tell your members it exists, and tell us when something on the site is broken or confusing. No budget line, no paperwork, and no minimum sign-ups. If your chapter tries it and it isn't useful, tell us that too. We'd rather fix it than keep a logo.</p>
      </div>

      <div class="ch-block">
        <h3 class="ch-h">Questions</h3>
        <div class="ch-faq">${FAQ.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div>
      </div>

      <div class="ch-cta">
        <h3>Let's talk.</h3>
        <p>Send us one message with your chapter name, your school, and about how many members you have. We'll get back to you the same week with a link, the promo pack, and a time for a 15-minute call. Chapters that start before their district conference get the most out of it.</p>
        <div class="ch-btns">
          <a class="btn-primary" href="${MAIL}">farm4glass@gmail.com</a>
          <a class="btn-ghost" href="${GUIDE_URL}" target="_blank" rel="noopener">Partnership guide</a>
        </div>
        <small>Not ready to commit? Ask for a member link and let a few competitors try it first. No hard feelings either way.</small>
      </div>
    </div>`;
  if (footer) land.insertBefore(sec, footer); else land.appendChild(sec);

  const links = land.querySelector(".nav-links");
  if (links) {
    const a = document.createElement("a");
    a.href = "#chapters";
    a.textContent = "For Chapters";
    links.insertBefore(a, document.getElementById("landingLogin"));

    let was = false;
    const route = () => {
      const on = location.hash === "#chapters";
      land.classList.toggle("sc-chapters", on);
      a.classList.toggle("current", on);
      if (on) scrollTo(0, 0);
      else if (was && location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
      was = on;
    };
    addEventListener("hashchange", route);
    route();
  }
})();
