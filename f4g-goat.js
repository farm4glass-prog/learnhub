/* Farm4Glass living goat. Load right AFTER landing-v3.js. No new art needed:
   it brings your existing goat.png to life without replacing it.
   It only sets the standalone CSS properties translate / rotate / scale, so it
   never fights the climb animation, and it never uses `transform` or `animation`. */
(() => {
  const goat = document.querySelector(".f3-goat");
  if (!goat || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const scene = goat.closest(".f3-scene") || goat.parentElement;

  const S = { t: 0, y: 0, vy: 0, air: false, sq: 0, wig: 0, wt: 0, lookX: 0, lookT: 0, on: false, raf: 0, last: 0, clicks: 0 };

  function frame(now) {
    const dt = Math.min(0.05, (now - S.last) / 1000 || 0.016);
    S.last = now; S.t += dt;

    // hop physics
    if (S.air) {
      S.vy += 1800 * dt; S.y += S.vy * dt;
      if (S.y >= 0) { S.y = 0; S.vy = 0; S.air = false; S.sq = 0.14; }
    }
    S.sq *= Math.exp(-12 * dt);
    S.wig *= Math.exp(-2.2 * dt); S.wt += dt;
    S.lookX += (S.lookT - S.lookX) * Math.min(1, dt * 6);

    const breathe = 1 + 0.018 * Math.sin(S.t * 2 * Math.PI / 3.6);
    const sway = 1.3 * Math.sin(S.t * 2 * Math.PI / 5.2);
    const stretch = S.air ? -Math.min(0.07, Math.abs(S.vy) / 5500) : 0;
    const q = S.sq + stretch;

    goat.style.translate = `${(S.lookX * 6).toFixed(2)}px ${S.y.toFixed(2)}px`;
    goat.style.rotate = `${(sway + S.lookX * 3 + S.wig * Math.sin(S.wt * 28)).toFixed(2)}deg`;
    goat.style.scale = `${(breathe * (1 + q)).toFixed(4)} ${(breathe * (1 - q)).toFixed(4)}`;
    S.raf = S.on ? requestAnimationFrame(frame) : 0;
  }
  const run = on => { S.on = on && !document.hidden; if (S.on && !S.raf) { S.last = performance.now(); S.raf = requestAnimationFrame(frame); } };
  new IntersectionObserver(e => run(e[0].isIntersecting)).observe(goat);
  document.addEventListener("visibilitychange", () => run(!document.hidden));

  const hop = (power = 380) => { if (!S.air) { S.air = true; S.vy = -power; } };
  function celebrate() {
    hop(560); S.wig = 14; S.wt = 0;
    setTimeout(() => hop(420), 520);
    const r = goat.getBoundingClientRect();
    window.f4gBurst?.(r.left + r.width / 2, r.top + r.height * 0.3, 36, 190);
  }
  window.f4gGoat = { hop, celebrate };

  // the goat leans toward your cursor (mouse only)
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    addEventListener("pointermove", e => {
      const r = goat.getBoundingClientRect();
      S.lookT = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (innerWidth / 2)));
    }, { passive: true });
  }

  // tap the goat: hop. Three quick taps: party.
  goat.style.cursor = "pointer";
  document.addEventListener("click", e => {
    const r = goat.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    S.clicks++; clearTimeout(S.ct); S.ct = setTimeout(() => S.clicks = 0, 900);
    S.clicks >= 3 ? (S.clicks = 0, celebrate()) : hop();
  });

  // reaching the summit (landing-v3 starts the climb by adding .go, summit is ~5.8s later)
  let armed = false;
  const arm = () => { if (!armed && scene.classList.contains("go")) { armed = true; setTimeout(celebrate, 5900); } };
  new MutationObserver(arm).observe(scene, { attributes: true, attributeFilter: ["class"] });
  arm();
})();
