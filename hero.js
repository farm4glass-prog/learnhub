/* FARM4GLASS — hero.js. Load AFTER redesign.js (and before script.js).
   Builds the new hero and reuses the mountain climb, sign-in button,
   trailer button and stats from the old one. */
(function () {
  "use strict";
  const old = document.getElementById("hero");
  if (!old) return;
  const hero = document.createElement("section");
  hero.innerHTML = `
    <div class="hx-copy">
      <h1>Your next DECA win starts here.</h1>
      <p>Master your events, sharpen your skills, and climb your way to DECA greatness.</p>
      <div class="hx-btns"><a class="hx-ghost" href="#features">Explore the Platform</a></div>
      <div class="hx-minor"><a href="demo.html">Try Demo</a></div>
    </div>
    <div class="hx-stage">
      <div class="hx-card hx-q">
        <small>Sample exam question</small>
        <b>Which channel has no intermediaries?</b>
        <button type="button">Indirect</button><button type="button" data-ok>Direct</button>
        <span aria-live="polite"></span>
      </div>
      <div class="hx-card hx-xp">
        <small>Sample progress</small>
        <b>Cow, 1,860 XP</b>
        <i><u></u></i>
        <span>640 XP to Goat</span>
      </div>
      <div class="hx-card hx-rp">
        <small>Roleplay prep timer</small>
        <b class="hx-time">10:00</b>
      </div>
      <ul class="hx-badges" aria-label="Badges you can earn"><li>First Hay Bale</li><li>Barn Burner</li><li>Ranch Legend</li></ul>
    </div>`;

  const move = (node, parent, first) => node && (first ? parent.prepend(node) : parent.appendChild(node));
  const btns = hero.querySelector(".hx-btns");
  move(document.getElementById("heroLogin"), btns, true);
  const trailer = [...old.querySelectorAll(".hero-btns button")].find(b => /trailer/i.test(b.textContent));
  move(trailer, hero.querySelector(".hx-minor"));
  const scene = old.querySelector(".f3-scene");
  if (scene) {
    scene.querySelectorAll(".rd-chip").forEach(c => c.remove());
    move(scene, hero.querySelector(".hx-stage"), true);
  }
  move(old.querySelector(".hero-stats-row"), hero.querySelector(".hx-copy"));

  old.id = "heroOld";
  old.style.setProperty("display", "none", "important");
  hero.id = "hero";
  hero.className = "hx";
  old.before(hero);

  hero.querySelector(".hx-q").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    const ok = b.hasAttribute("data-ok");
    b.className = ok ? "right" : "wrong";
    hero.querySelector(".hx-q span").textContent = ok ? "Correct!" : "Try the other one.";
  });

  // sample countdown: loops, and stays still for reduced motion
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    let s = 600;
    setInterval(() => {
      s = s > 0 ? s - 1 : 600;
      hero.querySelector(".hx-time").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    }, 1000);
  }
})();
