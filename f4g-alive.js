/* Farm4Glass motion layer: watches the page, never touches XP or auth. */
(() => {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (calm) return;
  const $ = s => document.querySelector(s);

  // Count a number up inside a text. Stops if other code rewrites the element.
  function count(el) {
    const full = el.textContent, m = full.match(/\d+/);
    if (!m) return;
    const end = +m[0], t0 = performance.now();
    let last = full;
    (function step(now) {
      if (el.textContent !== last) return;
      const t = Math.max(0, Math.min(1, (now - t0) / 900));
      last = full.replace(m[0], Math.round(end * (1 - (1 - t) ** 3)));
      el.textContent = last;
      if (t < 1) requestAnimationFrame(step);
    })(t0);
  }

  // Landing stats count when seen
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { io.unobserve(e.target); count(e.target); }
  }), { threshold: .6 });
  document.querySelectorAll(".hs-num").forEach(el => io.observe(el));

  // Quiz: progress bar glides from its last position, results XP counts up
  let lastWidth = "0%";
  const seen = new WeakSet();
  const view = $("#lessonView");
  if (view) new MutationObserver(() => {
    const bar = view.querySelector(".quiz-header .quiz-pbar-inner, .exam-header .quiz-pbar-inner");
    if (bar && !seen.has(bar)) {
      seen.add(bar);
      const to = bar.style.width;
      bar.style.width = lastWidth;
      bar.offsetWidth;
      bar.style.width = lastWidth = to;
    }
    const xp = view.querySelector("#quizXpLine, #examXpLine");
    if (xp && !seen.has(xp)) {
      seen.add(xp);
      if (/^\+\d+ XP Earned/.test(xp.textContent.trim())) count(xp);
    }
  }).observe(view, { childList: true, subtree: true });

  const onShow = (el, fn) => el && new MutationObserver(() => {
    if (!el.classList.contains("hidden")) fn();
  }).observe(el, { attributes: true, attributeFilter: ["class"] });

  // XP earned: the animal cards hop
  onShow($("#xpToast"), () => document.querySelectorAll(".sidebar-animal, .animal-card").forEach(el => {
    el.classList.remove("fa-hop"); el.offsetWidth; el.classList.add("fa-hop");
  }));

  // Level up: GOAT gets the big finish
  const modal = $("#levelUpModal");
  onShow(modal, () => {
    const goat = $("#modalAnimal").textContent.trim() === "Goat";
    modal.classList.toggle("fa-goat", goat);
    if (goat) [0, 500, 1000].forEach((d, i) => setTimeout(() =>
      window.f4gBurst?.(innerWidth * (.25 + i * .25), innerHeight * .4, 40, 220), d));
  });

  // Press ripple
  const BTN = ".btn-primary, .barn-btn, .next-btn, .complete-btn, .nav-login-btn";
  addEventListener("pointerdown", e => {
    if (!e.target.closest(BTN)) return;
    const r = document.createElement("span");
    r.className = "fa-ripple";
    r.style.left = e.clientX + "px"; r.style.top = e.clientY + "px";
    document.body.appendChild(r);
    setTimeout(() => r.remove(), 550);
  });

  // Magnetic buttons, mouse only
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.querySelectorAll("#landingPage :is(.btn-primary, .btn-ghost)").forEach(b => {
      b.addEventListener("pointermove", e => {
        const r = b.getBoundingClientRect();
        b.style.translate = `${(e.clientX - r.left - r.width / 2) * .12}px ${(e.clientY - r.top - r.height / 2) * .2}px`;
      });
      b.addEventListener("pointerleave", () => b.style.translate = "");
    });
  }
})();
