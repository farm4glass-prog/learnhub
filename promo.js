/* FARM4GLASS — promo.js: overview video, scroll zoom, feature story, Team tab,
   card glow. Plain script; index.html needs no changes. */
(function () {
  const land = document.getElementById('landingPage');
  const hero = document.getElementById('hero');
  if (!land || !hero) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const FEATURES = [
    ['Test prep', 'Human-made videos and practice questions sorted by clusters and instructional areas.',
      '<div class="m-q"><b>Which is a channel of distribution?</b><span>Price skimming</span><span class="ok">Wholesaler to retailer</span><span>Brand image</span></div>'],
    ['Roleplays', '4K+ practice roleplays that match the new 26-27 format. Human-made roleplay courses with videos and practice activities to guide you.',
      '<div class="m-rp"><strong>4K+</strong><span>practice roleplays</span><em>10:00 prep</em></div>'],
    ['Written', 'Human-made written event courses and activities to guide you, plus free HUMAN written feedback.',
      '<div class="m-doc"><b>Executive Summary</b><i></i><i></i><i></i><i></i><p>Great hook. Add your budget here.</p></div>'],
    ['Games', 'Krillion and daily games like Word Guess, Cluster Connections, Hidden Terms and Buzz Words.',
      '<div class="m-game">' + [...'GLASS'].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('') + '<p>Word Guess</p></div>'],
    ['Study plan', 'Plan around your conference for your test, written and roleplay prep.',
      '<div class="m-cal">' + Array.from({ length: 21 }, (_, i) => `<span style="--i:${i}" class="${i === 20 ? 'comp' : [1, 3, 6, 8, 11, 13, 16, 18].includes(i) ? 'study' : ''}"></span>`).join('') + '<p>Conference day, planned backwards</p></div>']
  ];

  /* ---------- video ---------- */
  const scenes = [
    '<div class="s-title"><h3>Farm4Glass</h3><p>Everything in one barn.</p></div>',
    ...FEATURES.map(f => `<div class="s-split"><h3>${f[0]}.</h3>${f[2]}</div>`),
    '<div class="s-title"><h3>Farm for glass.</h3><p>Free for every DECA member.</p></div>'
  ];
  const promo = document.createElement('section');
  promo.id = 'promo';
  promo.innerHTML = `
    <div class="f4p-frame" aria-label="Farm4Glass overview animation">
      <div class="f4p-screen">${scenes.map(s => `<div class="f4p-scene">${s}</div>`).join('')}</div>
      <div class="f4p-bar">
        <button type="button" class="f4p-play">Pause</button>
        <div class="f4p-dots">${scenes.map((_, i) => `<button type="button" aria-label="Scene ${i + 1}"><i></i></button>`).join('')}</div>
        <button type="button" class="f4p-sound" aria-pressed="false">Play with sound</button>
      </div>
    </div>`;
  hero.after(promo);

  const frame = promo.querySelector('.f4p-frame');
  const els = [...promo.querySelectorAll('.f4p-scene')];
  const dots = [...promo.querySelectorAll('.f4p-dots button')];
  const playBtn = promo.querySelector('.f4p-play');
  const soundBtn = promo.querySelector('.f4p-sound');
  const LENGTH = 3600;
  let at = 0, time = 0, last = 0, playing = !calm, visible = false, audio = null, sound = false;

  // Soft synth notes, so there is no audio file to host.
  function chime() {
    if (!sound || !audio) return;
    const root = [261.6, 293.7, 329.6, 392, 440, 392, 523.3][at];
    [1, 1.25, 1.5, 2].forEach((m, i) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.14;
      o.type = 'triangle';
      o.frequency.value = root * m;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.08, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + 1.2);
    });
  }
  function show(i) {
    at = (i + els.length) % els.length;
    time = 0;
    els.forEach((e, n) => e.classList.toggle('on', n === at));
    dots.forEach((d, n) => d.firstChild.style.width = n < at ? '100%' : '0');
    if (visible) chime();
  }
  function setPlaying(v) {
    playing = v;
    playBtn.textContent = v ? 'Pause' : 'Play';
    frame.classList.toggle('paused', !v);
  }
  function tick(now) {
    const step = Math.min(now - last, 100);
    last = now;
    if (playing && visible && !document.hidden) {
      time += step;
      dots[at].firstChild.style.width = Math.min(100, time / LENGTH * 100) + '%';
      if (time >= LENGTH) show(at + 1);
    }
    requestAnimationFrame(tick);
  }
  playBtn.onclick = () => setPlaying(!playing);
  dots.forEach((d, i) => d.onclick = () => show(i));
  soundBtn.onclick = () => {
    sound = !sound;
    soundBtn.textContent = sound ? 'Mute' : 'Play with sound';
    soundBtn.setAttribute('aria-pressed', sound);
    const AC = window.AudioContext || window.webkitAudioContext;
    if (sound && AC) { audio = audio || new AC(); audio.resume(); setPlaying(true); show(0); }
  };
  new IntersectionObserver(es => visible = es[0].isIntersecting, { threshold: 0.3 }).observe(frame);
  show(0);
  setPlaying(playing);
  requestAnimationFrame(tick);

  /* ---------- feature story replaces the old bento grid ---------- */
  const features = document.getElementById('features');
  if (features) {
    features.querySelector('.section-head').innerHTML = '<h2>Everything in one barn.</h2>';
    features.querySelector('.features-grid').outerHTML = '<div class="f4p-story">' + FEATURES.map(f =>
      `<article class="f4p-row"><div><h3>${f[0]}</h3><p>${f[1]}</p></div><div class="f4p-demo">${f[2]}</div></article>`).join('') + '</div>';
    features.classList.add('in');
    const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('on', e.isIntersecting)), { threshold: 0.35 });
    features.querySelectorAll('.f4p-row').forEach(r => io.observe(r));
  }
  const stat = hero.querySelector('.hs-num');
  if (stat) stat.textContent = '4K+';

  /* ---------- Team as its own tab (#team) ---------- */
  const links = land.querySelector('.nav-links');
  const team = document.getElementById('team');
  if (links && team) {
    const a = document.createElement('a');
    a.href = '#team';
    a.textContent = 'Team';
    links.insertBefore(a, document.getElementById('landingLogin'));
    const route = () => {
      const on = location.hash === '#team';
      const was = land.classList.contains('f4p-team');
      land.classList.toggle('f4p-team', on);
      a.classList.toggle('current', on);
      if (on) { team.classList.add('in'); scrollTo(0, 0); }
      else if (was) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    };
    addEventListener('hashchange', route);
    route();
  }

  /* ---------- scroll: zoom into the video + progress bar ---------- */
  const progress = document.createElement('div');
  progress.className = 'f4p-progress';
  document.body.appendChild(progress);
  function onScroll() {
    const max = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    if (calm) return;
    const top = promo.getBoundingClientRect().top;
    const p = Math.max(0, Math.min(1, (innerHeight * 0.65 - top) / (innerHeight * 0.55)));
    frame.style.setProperty('--zoom', p.toFixed(3));
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  /* ---------- interactive cards, landing + portal ---------- */
  const CARDS = '.stat-card,.course-card-new,.widget,.pasture-row,.lesson-row,.team-card,.guest-card,.roadmap-card';
  document.addEventListener('pointermove', e => {
    const c = e.target.closest?.(CARDS);
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.classList.add('f4p-glow');
    c.style.setProperty('--mx', e.clientX - r.left + 'px');
    c.style.setProperty('--my', e.clientY - r.top + 'px');
  }, { passive: true });

  // Tap your animal card to make it hop.
  const pet = document.getElementById('dashAnimalCard');
  pet?.addEventListener('click', () => {
    pet.classList.remove('f4p-hop');
    void pet.offsetWidth;
    pet.classList.add('f4p-hop');
    window.f4gBurstFrom?.(pet, 18);
  });
})();
