/* FARM4GLASS — landing-v3.js  (plain script; load AFTER promo.js)
   1. hero: text left, goat climbing a mountain to goat status on the right
   2. trailer: moved into a popup that opens when the site loads (once per visit)
   3. features: swipeable card carousel */
(function () {
  "use strict";
  const land = document.getElementById("landingPage"), hero = document.getElementById("hero");
  if (!land || !hero) return;

  /* ---------- 1. hero ---------- */
  const wrap = hero.querySelector(".pv-copy");
  if (wrap) { [...wrap.children].forEach(n => hero.insertBefore(n, wrap)); wrap.remove(); }
  hero.classList.add("f3");

  const stars = [[60, 70], [120, 140], [420, 90], [470, 180], [90, 250], [380, 40], [300, 70]]
    .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 1.6 : 2.4}" fill="#fff" opacity=".7"/>`).join("");
  const SCENE = `<div class="f3-scene">
    <svg class="f3-mtn" viewBox="0 0 520 560" aria-hidden="true">
      <defs>
        <linearGradient id="f3m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd0f2"/><stop offset="1" stop-color="#0f5f8c"/></linearGradient>
        <radialGradient id="f3g"><stop offset="0" stop-color="#bfe9ff" stop-opacity=".5"/><stop offset="1" stop-color="#bfe9ff" stop-opacity="0"/></radialGradient>
      </defs>
      <circle cx="260" cy="250" r="240" fill="url(#f3g)"/>${stars}
      <path d="M-10 560 90 400l60 70 60-90 50 180Z" fill="#12507a" opacity=".75"/>
      <path d="M270 560l90-150 60 60 50-70 70 160Z" fill="#12507a" opacity=".75"/>
      <path d="M30 560 200 330Q260 255 320 330L490 560Z" fill="url(#f3m)"/>
      <path d="M260 292 320 330 490 560H330Z" fill="#0a1a2b" opacity=".18"/>
      <path d="M178 362 200 330Q260 255 320 330L342 362Q322 346 308 368 288 344 270 370 250 346 232 368 212 350 178 362Z" fill="#fff"/>
      <ellipse cx="260" cy="298" rx="50" ry="7" fill="#a5e3ff" opacity=".55"/>
      <path class="f3-trail" d="M97 470 L200 332 Q238 296 260 296" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="1 10"/>
      <path d="M0 560V525Q130 495 260 518T520 508V560Z" fill="#f7fbff"/>
    </svg>
    <img class="f3-goat" src="goat.png" alt="A goat climbing a mountain to the peak">
    <svg class="f3-glass" viewBox="0 0 80 118" aria-label="DECA glass trophy">
      <rect x="8" y="4" width="64" height="92" rx="3" fill="#bfe9ff" fill-opacity=".38" stroke="#e6f6ff" stroke-width="1.5"/>
      <rect x="52" y="4" width="20" height="92" rx="3" fill="#167db5" fill-opacity=".9"/>
      <path d="M17 17l5-5 5 5-5 5Z" fill="none" stroke="#fff" stroke-width="2"/>
      <text x="30" y="21" font-family="Montserrat,sans-serif" font-weight="800" font-size="11" fill="#fff">DECA</text>
      <text x="14" y="44" font-family="Montserrat,sans-serif" font-weight="800" font-size="7" fill="#fff">FIRST PLACE</text>
      <polygon class="f3-glint" points="12,8 26,8 14,92 8,92" fill="#fff"/>
      <rect x="2" y="96" width="76" height="15" rx="3" fill="#a0642d"/>
      <ellipse cx="9" cy="100" rx="7" ry="6" fill="#8b7355"/><ellipse cx="71" cy="100" rx="7" ry="6" fill="#8b7355"/>
    </svg>
    <div class="f3-status">GOAT STATUS UNLOCKED</div></div>`;
  const vis = hero.querySelector(".hero-visual");
  if (vis) vis.insertAdjacentHTML("afterbegin", SCENE);

  // Starts the climb once (adds .go to the scene). Confetti fires when the goat reaches the top.
  const scene = hero.querySelector(".f3-scene");
  let climbed = false;
  const startClimb = () => {
    if (climbed || !scene) return;
    climbed = true;
    scene.classList.add("go");
    setTimeout(() => {
      try {
        if (window.f4gBurst && !land.classList.contains("hidden")) {
          const r = scene.getBoundingClientRect();
          window.f4gBurst(r.left + r.width * 0.5, r.top + r.height * 0.42, 40, 200);
        }
      } catch (e) { /* confetti is optional */ }
    }, 5800);
  };

  /* ---------- 2. trailer popup ---------- */
  const promo = document.getElementById("promo");
  if (promo) {
    const modal = document.createElement("div");
    modal.className = "f3-modal"; modal.setAttribute("role", "dialog"); modal.setAttribute("aria-modal", "true"); modal.setAttribute("aria-label", "Farm4Glass trailer");
    const box = document.createElement("div"); box.className = "f3-box";
    const x = document.createElement("button"); x.className = "f3-x"; x.type = "button"; x.setAttribute("aria-label", "Close trailer"); x.innerHTML = "&times;";
    box.append(x, promo); modal.appendChild(box); document.body.appendChild(modal);

    // display:none when closed, so promo.js's IntersectionObserver pauses the video and music by itself
    const open = () => { modal.classList.add("open"); document.body.classList.add("f3-lock"); };
    const close = () => { modal.classList.remove("open"); document.body.classList.remove("f3-lock"); startClimb(); };
    x.addEventListener("click", close);
    modal.addEventListener("click", e => { if (e.target === modal) close(); });
    addEventListener("keydown", e => { if (e.key === "Escape" && modal.classList.contains("open")) close(); });

    const btns = hero.querySelector(".hero-btns");
    if (btns) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn-ghost"; b.textContent = "\u25B6 Watch trailer";
      b.addEventListener("click", open); btns.appendChild(b);
    }
    let seen = false;
    try { seen = !!sessionStorage.getItem("f3-trailer"); sessionStorage.setItem("f3-trailer", "1"); } catch (e) { /* storage blocked */ }
    if (seen) {
      setTimeout(startClimb, 300);
    } else {
      setTimeout(() => {
        if (!land.classList.contains("hidden")) open();   // climb starts when they close it
        else startClimb();
      }, 1200);
    }
  } else {
    setTimeout(startClimb, 300);
  }

  /* ---------- 3. swipe cards ---------- */
  const FE = [
    ["Test prep", "Human-made videos and practice questions sorted by clusters and instructional areas.",
      '<div class="m-q"><b>Which is a channel of distribution?</b><span>Price skimming</span><span class="ok">Wholesaler to retailer</span><span>Brand image</span></div>'],
    ["Roleplays", "4K+ practice roleplays that match the new 26-27 format, plus human-made roleplay courses to guide you.",
      '<div class="m-rp"><strong>4K+</strong><span>practice roleplays</span><em>10:00 prep</em></div>'],
    ["Written", "Human-made written event courses and activities, plus free HUMAN written feedback.",
      '<div class="m-doc"><b>Executive Summary</b><i></i><i></i><i></i><i></i><p>Great hook. Add your budget here.</p></div>'],
    ["Games", "Krillion and daily games like Word Guess, Cluster Connections, Hidden Terms and Buzz Words.",
      '<div class="m-game">' + [..."GLASS"].map((c, i) => `<span style="--i:${i}">${c}</span>`).join("") + "<p>Word Guess</p></div>"],
    ["Study plan", "Plan around your conference for your test, written and roleplay prep.",
      '<div class="m-cal">' + Array.from({ length: 21 }, (_, i) => `<span style="--i:${i}" class="${i === 20 ? "comp" : [1, 3, 6, 8, 11, 13, 16, 18].includes(i) ? "study" : ""}"></span>`).join("") + "<p>Conference day, planned backwards</p></div>"]
  ];
  const old = document.querySelector("#features .f4p-story, #features .features-grid");
  if (old) {
    old.outerHTML = `<div class="f3-car"><div class="f3-track">${FE.map((f, i) =>
      `<article class="f3-card"><div class="f4p-demo">${f[2]}</div><div class="f3-body"><span class="f3-n">0${i + 1}</span><h3>${f[0]}</h3><p>${f[1]}</p></div></article>`).join("")}</div>
      <div class="f3-nav"><button class="f3-arrow" type="button" data-d="-1" aria-label="Previous">\u2039</button>
      <div class="f3-dots">${FE.map((f, i) => `<button class="f3-dot" type="button" aria-label="Card ${i + 1}"></button>`).join("")}</div>
      <button class="f3-arrow" type="button" data-d="1" aria-label="Next">\u203A</button></div><p class="f3-hint">Swipe or drag</p></div>`;
    const track = document.querySelector(".f3-track"), cards = [...track.children], dots = [...document.querySelectorAll(".f3-dot")];
    const center = c => c.offsetLeft - (track.clientWidth - c.offsetWidth) / 2;
    const near = () => { const m = track.scrollLeft; return cards.reduce((b, c, i) => Math.abs(center(c) - m) < Math.abs(center(cards[b]) - m) ? i : b, 0); };
    const paint = () => { const n = near(); dots.forEach((d, i) => d.classList.toggle("cur", i === n)); };
    document.querySelectorAll(".f3-arrow").forEach(a => a.addEventListener("click", () =>
      track.scrollTo({ left: center(cards[Math.max(0, Math.min(cards.length - 1, near() + +a.dataset.d))]), behavior: "smooth" })));
    dots.forEach((d, i) => d.addEventListener("click", () => track.scrollTo({ left: center(cards[i]), behavior: "smooth" })));
    let raf = 0; track.addEventListener("scroll", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); }, { passive: true });
    new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle("on", e.isIntersecting)), { root: track, threshold: 0.6 }).observe && cards.forEach(c =>
      (window.__f3io = window.__f3io || new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle("on", e.isIntersecting)), { root: track, threshold: 0.6 })).observe(c));
    // mouse drag (touch already swipes natively)
    let down = false, sx = 0, sl = 0;
    track.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse") return; down = true; sx = e.clientX; sl = track.scrollLeft; track.classList.add("drag"); });
    addEventListener("pointermove", e => { if (down) track.scrollLeft = sl - (e.clientX - sx); });
    addEventListener("pointerup", () => { if (!down) return; down = false; track.classList.remove("drag"); });
    requestAnimationFrame(() => { track.scrollLeft = center(cards[0]); paint(); });
  }
})();
