/* FARM4GLASS — slider.js
   Turns the tabbed showcase into a slider, with no goat and cleaner text.
   Load it right AFTER showcase.js and BEFORE script.js. */
(function () {
  "use strict";
  const oldWrap = document.querySelector("#features .sc-wrap");
  if (!oldWrap) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // collect each tab's content from showcase.js
  const items = [...oldWrap.querySelectorAll(".sc-pill")].map(pill => {
    pill.click();
    const copy = oldWrap.querySelector(".sc-copy").cloneNode(true);
    copy.querySelector(".sc-eyebrow").textContent = pill.textContent;
    return { name: pill.textContent, copy: copy.innerHTML, mock: oldWrap.querySelector(".sc-device").innerHTML };
  });

  const wrap = document.createElement("div");
  wrap.className = "sc-wrap sc-slider";
  wrap.innerHTML = `
    <h2 class="sc-title">Everything inside Farm4Glass</h2>
    <div class="sc-track" tabindex="0" role="region" aria-label="Features">
      ${items.map(f => `<div class="sc-panel enter still"><div class="sc-copy">${f.copy}</div><div class="sc-stage"><div class="sc-device">${f.mock}</div></div></div>`).join("")}
    </div>
    <div class="sc-nav">
      <button class="sc-arrow" type="button" data-step="-1" aria-label="Previous">&#8249;</button>
      <div class="sc-marks">${items.map((f, i) => `<button type="button" data-i="${i}" aria-label="${f.name}"></button>`).join("")}</div>
      <button class="sc-arrow" type="button" data-step="1" aria-label="Next">&#8250;</button>
    </div>`;
  oldWrap.replaceWith(wrap);

  const style = document.createElement("style");
  style.textContent = `
    .sc-track { display: flex; overflow: auto hidden; scroll-snap-type: x mandatory; scrollbar-width: none; }
    .sc-track::-webkit-scrollbar { display: none; }
    .sc-track > .sc-panel { flex: 0 0 100%; min-width: 0; box-sizing: border-box; padding: 20px 12px; overflow: hidden; scroll-snap-align: start; scroll-snap-stop: always; }
    .sc-nav { display: flex; justify-content: center; align-items: center; gap: 14px; margin-top: 18px; }
    .sc-arrow { width: 44px; height: 44px; flex: none; border-radius: 50%; border: 1px solid rgba(10,26,43,.15); background: #fff; color: #0a1a2b; font-size: 28px; line-height: 1; cursor: pointer; }
    .sc-marks { display: flex; gap: 5px; }
    .sc-marks button { width: 8px; height: 8px; padding: 0; border: 0; border-radius: 99px; background: rgba(10,26,43,.18); cursor: pointer; }
    .sc-marks button[aria-current="true"] { width: 24px; background: var(--blue); }
    #features .sc-slider .sc-title { text-align: left; font-size: clamp(32px, 4.2vw, 56px); letter-spacing: -.035em; padding: 0 12px; margin-bottom: 18px; }
    .sc-slider .sc-dot { display: none; }
    .sc-slider .sc-eyebrow { font-size: 15px; letter-spacing: 0; color: var(--blue); margin-bottom: 10px; }
    .sc-slider .sc-h { font-size: clamp(32px, 3.6vw, 48px); letter-spacing: -.03em; line-height: 1.12; text-wrap: balance; }
    .sc-slider .sc-desc { font-size: 17px; color: #33536f; }
    .sc-slider .sc-list li { font-size: 15.5px; font-weight: 500; }
    .sc-slider .sc-stage { padding: 26px; }
    /* upright card on a solid blue backdrop */
    .sc-slider .sc-device::before, .sc-slider .sc-device::after { display: none; }
    .sc-slider .sc-device { transform: none; width: 100%; box-sizing: border-box; background: #fff; border-radius: 18px; box-shadow: 0 24px 48px rgba(5,25,45,.35); }
    .sc-slider .sc-stage { display: flex; align-items: center; align-self: stretch; padding: 40px; border-radius: 32px; background: #0f5f8c; }
    .sc-slider .sc-panel.enter:not(.still) .sc-device { animation: sc-up .6s ease both; }
    @media (max-width: 900px) { .sc-track > .sc-panel { padding: 12px 6px; align-content: start; } .sc-slider .sc-stage { padding: 16px; border-radius: 22px; } }`;
  document.head.appendChild(style);

  const track = wrap.querySelector(".sc-track");
  const slides = [...track.children];
  const marks = [...wrap.querySelectorAll(".sc-marks button")];
  let idx = -1, timer = null;

  function activate(i) {
    if (i === idx || !slides[i]) return;
    if (slides[idx]) slides[idx].classList.add("still");
    idx = i;
    marks.forEach((m, k) => m.setAttribute("aria-current", String(k === i)));
    if (calm) return;
    slides[i].classList.remove("enter", "still");
    void slides[i].offsetWidth;
    slides[i].classList.add("enter");
  }
  const go = i => track.scrollTo({ left: ((i + slides.length) % slides.length) * track.clientWidth, behavior: calm ? "auto" : "smooth" });

  track.addEventListener("scroll", () => {
    if (track.clientWidth) activate(Math.round(track.scrollLeft / track.clientWidth));
  }, { passive: true });
  wrap.querySelector(".sc-nav").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (b) go(b.dataset.step ? idx + Number(b.dataset.step) : Number(b.dataset.i));
  });
  // auto-slide; any interaction just restarts the countdown
  function play() {
    clearInterval(timer);
    if (calm) return;
    timer = setInterval(() => {
      const r = track.getBoundingClientRect();
      if (!document.hidden && r.height && r.top < innerHeight && r.bottom > 0) go(idx + 1);
    }, 5000);
  }
  ["pointerdown", "pointerup", "touchend", "wheel", "keydown"].forEach(t => wrap.addEventListener(t, play, { passive: true }));

  activate(0);
  play();
})();
