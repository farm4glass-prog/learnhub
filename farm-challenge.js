/* =========================================================================
   FARM4GLASS — FARM CHALLENGE: "The Winter Harvest"
   -------------------------------------------------------------------------
   Self-contained module. Loads after script.js, reuses its Firebase app, and
   wraps window.showTab, the same way farm-closet.js and krillion.js do.
   script.js needs NO changes.

   Window: Dec 12, 2026 12:00 AM PT  ->  Jan 18, 2027 11:59 PM PT.
   To change the dates, edit START / END below AND chStart() / chEnd() in
   firestore.rules (they must match).

   How points work
     points = (your XP now) - (your XP when you registered, or when the
     challenge opened, whichever is later)
   The Firestore rules check that subtraction against your real XP, so a
   student can't type in a bigger number from the console. XP itself is
   already protected by the XP guard + admin review queue.

   Collections
     challengeEntries/{uid}  PRIVATE: name, email, baseline, points, status
     challengeBoard/{uid}    PUBLIC:  "First L.", points  (leaderboard)
   ========================================================================= */

import { getApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, getDocs, collection, query, orderBy, limit,
  writeBatch, serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

const app = getApp();
const auth = getAuth(app);
const db = getFirestore(app);

/* ---------- settings ---------- */
const ADMIN_EMAIL = "farm4glass@gmail.com";
const DAY = 86400000;
const START = Date.UTC(2026, 11, 12, 8, 0, 0);   // Dec 12 2026 00:00 PST
const TOTAL_DAYS = 38;                           // Dec 12 .. Jan 18 inclusive
const END = START + TOTAL_DAYS * DAY;            // Jan 19 2027 00:00 PST
const PRIZE = "$25 gift card";

const STAGES = [
  { min: 0,    name: "Seed",     note: "Every harvest starts here." },
  { min: 100,  name: "Sprout",   note: "First green shoots." },
  { min: 250,  name: "Seedling", note: "Roots are taking hold." },
  { min: 500,  name: "Growing",  note: "Halfway to something big." },
  { min: 900,  name: "In bloom", note: "Now you're showing off." },
  { min: 1500, name: "Harvest",  note: "Fully grown. Bring in the crop." }
];

const BAD_DOMAINS = [
  "mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com", "temp-mail.org",
  "yopmail.com", "trashmail.com", "sharklasers.com", "getnada.com", "throwawaymail.com",
  "dispostable.com", "maildrop.cc", "example.com", "test.com", "fake.com"
];

const TYPE_LABELS = {
  video: "Video", article: "Article", activity: "Activity",
  quiz: "Practice questions", exam: "Practice exam", review: "Entry check"
};

/* ---------- state ---------- */
let user = null;
let userData = null;
let entry = null;
let board = [];
let loaded = false;
let loadError = "";
let selectedStage = null;
let selectedWeek = null;
let clockTimer = null;
let syncing = false;
let adminRows = null;
let adminError = "";
let lastXpText = null;

/* ---------- small helpers ---------- */
const root = () => document.getElementById("challengeContent");
const tabActive = () => document.getElementById("challenge")?.classList.contains("active");
const isAdminUser = () => !!user && user.email === ADMIN_EMAIL;

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function ptFmt(ms, opts) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", ...opts }).format(ms);
}
function dayLabel(i) { return ptFmt(START + i * DAY + 12 * 3600000, { month: "short", day: "numeric" }); }
function phase() {
  const now = Date.now();
  return now < START ? "pre" : now < END ? "live" : "ended";
}
function icon(name) {
  const p = {
    trophy: '<path d="M8 4h8v4a4 4 0 0 1-8 0V4z"/><path d="M8 4H4v2a4 4 0 0 0 4 4"/><path d="M16 4h4v2a4 4 0 0 1-4 4"/><path d="M10 15h4v3h-4z"/><path d="M8 21h8"/>',
    check: '<path d="m20 6-11 11-5-5"/>',
    alert: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>',
    download: '<path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M4 21h16"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6l-8-3z"/><path d="m9 12 2 2 4-4"/>'
  }[name] || "";
  return `<span class="icon-svg"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg></span>`;
}

/* ---------- plants (one per stage) ---------- */
function leaf(y, s) {
  return `<path d="M30 ${y}c-${s} 0-${s + 3}-5-${s + 3}-9 ${s} 0 ${s + 3} 4 ${s + 3} 9z"/>` +
         `<path d="M30 ${y}c${s} 0 ${s + 3}-5 ${s + 3}-9-${s} 0-${s + 3} 4-${s + 3} 9z"/>`;
}
const PLANTS = [
  () => `<ellipse cx="30" cy="61" rx="4.5" ry="3"/>`,
  () => `<path d="M30 62V50"/>${leaf(52, 5)}`,
  () => `<path d="M30 62V38"/>${leaf(56, 6)}${leaf(46, 5)}`,
  () => `<path d="M30 62V28"/>${leaf(58, 7)}${leaf(48, 6)}${leaf(38, 5)}`,
  () => `<path d="M30 62V24"/>${leaf(58, 7)}${leaf(48, 6)}<circle cx="30" cy="18" r="5"/><path d="M30 11V8M30 25v1M23 18h-3M37 18h3"/>`,
  () => `<path d="M30 62V16"/>${leaf(58, 6)}` +
        `<path d="M30 30c-4 0-6-3-6-6 4 0 6 3 6 6zM30 30c4 0 6-3 6-6-4 0-6 3-6 6zM30 22c-4 0-6-3-6-6 4 0 6 3 6 6zM30 22c4 0 6-3 6-6-4 0-6 3-6 6zM30 14c-3-2-3-5 0-8 3 3 3 6 0 8z"/>`
];
function plotSvg(level) {
  return `<svg viewBox="0 0 60 80" class="fc-plot-svg" aria-hidden="true">
    <path class="fc-soil" d="M6 64h48c0 8-10 12-24 12S6 72 6 64z"/>
    <g class="fc-plant">${PLANTS[level]()}</g>
  </svg>`;
}

/* ---------- data ---------- */
function stageIndex(points) {
  let idx = 0;
  STAGES.forEach((s, i) => { if (points >= s.min) idx = i; });
  return idx;
}

function windowEntries() {
  const regMs = entry?.registeredAt?.toMillis ? entry.registeredAt.toMillis() : 0;
  const floor = Math.max(START, regMs);
  return (userData?.activityLog || [])
    .map(e => ({ ...e, t: e.at ? Date.parse(e.at) : Date.parse((e.date || "") + "T20:00:00Z") }))
    .filter(e => (e.xp || 0) > 0 && e.t >= floor && e.t < END);
}

async function loadMine() {
  if (!user) return;
  const [u, e] = await Promise.all([
    getDoc(doc(db, "users", user.uid)),
    getDoc(doc(db, "challengeEntries", user.uid))
  ]);
  userData = u.data() || {};
  entry = e.exists() ? e.data() : null;
}

async function loadBoard() {
  try {
    const snap = await getDocs(query(collection(db, "challengeBoard"), orderBy("points", "desc"), limit(300)));
    board = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    board.sort((a, b) => (b.points || 0) - (a.points || 0) ||
      (a.updatedAt?.toMillis?.() || 0) - (b.updatedAt?.toMillis?.() || 0));
  } catch (e) {
    console.error("Couldn't load the challenge leaderboard — publish the new firestore.rules:", e);
    board = [];
  }
}

// Keeps the stored points equal to (xp now - baseline). The rules enforce it.
async function syncPoints() {
  if (!user || !entry || entry.disqualified || syncing) return;
  const now = Date.now();
  if (now >= END) return;
  syncing = true;
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    userData = snap.data() || userData;
    const xp = Number(userData.xp) || 0;

    let baseline = entry.baselineXp;
    let points;
    if (now < START) { baseline = xp; points = 0; }
    else { points = Math.max(0, xp - baseline); }

    if (baseline === entry.baselineXp && points === entry.points) return;

    const batch = writeBatch(db);
    batch.update(doc(db, "challengeEntries", user.uid), { baselineXp: baseline, points, updatedAt: serverTimestamp() });
    batch.set(doc(db, "challengeBoard", user.uid), {
      uid: user.uid, displayName: boardName(entry.firstName, entry.lastName), points, updatedAt: serverTimestamp()
    });
    await batch.commit();
    entry = { ...entry, baselineXp: baseline, points };
  } catch (e) {
    console.error("Couldn't sync challenge points:", e);
  } finally {
    syncing = false;
  }
}

function boardName(first, last) {
  return `${first} ${String(last || "?")[0].toUpperCase()}.`;
}

/* ---------- registration ---------- */
const NAME_RE = /^[A-Za-z][A-Za-z .'-]{1,39}$/;
const EMAIL_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;

function nameProblem(value, label) {
  if (!NAME_RE.test(value)) return `${label}: use letters only, 2 to 40 characters.`;
  if (/(.)\1{3,}/i.test(value)) return `${label} doesn't look like a real name.`;
  if (/https?|www|\.com|\.net|\.org/i.test(value)) return `${label} can't contain a web address.`;
  return "";
}

function setFormMessage(text) {
  const el = document.getElementById("fcFormMsg");
  if (el) el.textContent = text || "";
}

async function register() {
  if (!user) return;
  if (Date.now() >= END) return setFormMessage("The challenge has ended.");

  const val = id => (document.getElementById(id)?.value || "").trim().replace(/\s+/g, " ");
  const first = val("fcFirst");
  const last = val("fcLast");
  const email = val("fcEmail").toLowerCase();
  const agreed = document.getElementById("fcAgree")?.checked;
  const trap = document.getElementById("fcWebsite")?.value;

  if (trap) return;  // honeypot: real people never see this field
  const problem = nameProblem(first, "First name") || nameProblem(last, "Last name");
  if (problem) return setFormMessage(problem);
  if (!EMAIL_RE.test(email)) return setFormMessage("Enter a real email address. That's where the gift card goes.");
  const domain = email.split("@")[1] || "";
  if (BAD_DOMAINS.includes(domain)) return setFormMessage("Disposable or placeholder email addresses aren't allowed.");
  if (!agreed) return setFormMessage("Check the box to confirm you've read the rules.");

  const btn = document.getElementById("fcRegisterBtn");
  if (btn) { btn.disabled = true; btn.textContent = "Registering..."; }
  setFormMessage("");

  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    userData = snap.data() || {};
    const xp = Number(userData.xp) || 0;

    const batch = writeBatch(db);
    batch.set(doc(db, "challengeEntries", user.uid), {
      uid: user.uid, firstName: first, lastName: last, email,
      baselineXp: xp, points: 0, agreed: true, disqualified: false,
      registeredAt: serverTimestamp(), updatedAt: serverTimestamp()
    });
    batch.set(doc(db, "challengeBoard", user.uid), {
      uid: user.uid, displayName: boardName(first, last), points: 0, updatedAt: serverTimestamp()
    });
    await batch.commit();

    await loadMine();
    await loadBoard();
    render();
    renderBanner();
    if (window.f4gBurst) window.f4gBurst(window.innerWidth / 2, window.innerHeight / 3, 36, 200);
    if (window.f4gNotice) window.f4gNotice("You're in", "Your plot is planted. Points count from here.");
  } catch (e) {
    console.error("Challenge registration failed:", e);
    if (btn) { btn.disabled = false; btn.textContent = "Plant my plot"; }
    setFormMessage(e && e.code === "permission-denied"
      ? "Couldn't register. If this keeps happening, the challenge rules may not be published yet."
      : "Couldn't register. Check your connection and try again.");
  }
}

/* ---------- rendering ---------- */
function clockHtml() {
  const now = Date.now();
  const ph = phase();
  if (ph === "ended") {
    return `<div class="fc-clock-label">Challenge closed</div><div class="fc-clock-done">Final results below</div>`;
  }
  const target = ph === "pre" ? START : END;
  let s = Math.max(0, Math.floor((target - now) / 1000));
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  const tile = (n, l) => `<div class="fc-tile"><b>${String(n).padStart(2, "0")}</b><span>${l}</span></div>`;
  return `<div class="fc-clock-label">${ph === "pre" ? "Opens in" : "Closes in"}</div>
          <div class="fc-tiles">${tile(d, "days")}${tile(h, "hrs")}${tile(m, "min")}${tile(s, "sec")}</div>`;
}

function startClock() {
  stopClock();
  clockTimer = setInterval(() => {
    const el = document.getElementById("fcClock");
    if (!el || !tabActive()) return stopClock();
    el.innerHTML = clockHtml();
  }, 1000);
}
function stopClock() { if (clockTimer) { clearInterval(clockTimer); clockTimer = null; } }

function heroHtml() {
  const ph = phase();
  const pill = ph === "pre" ? "Registration open" : ph === "live" ? "Live now" : "Finished";
  return `
    <section class="fc-hero">
      <div class="fc-hero-copy">
        <div class="fc-eyebrow"><span class="fc-pill ${ph}">${pill}</span> Free to enter · Dec 12 to Jan 18</div>
        <h2 class="fc-title">The Winter Harvest</h2>
        <p class="fc-lede">Five weeks, one leaderboard. Every point you earn from real study between Dec 12 and Jan 18 grows your plot. Most points at the close wins a <strong>${PRIZE}</strong>, sent by email.</p>
      </div>
      <div class="fc-clock" id="fcClock">${clockHtml()}</div>
    </section>`;
}

function registerHtml() {
  const ph = phase();
  if (ph === "ended") {
    return `<div class="fc-card"><h3>Registration is closed</h3><p class="fc-muted">The challenge ended Jan 18. Thanks for playing.</p></div>`;
  }
  const lateNote = ph === "live"
    ? `The challenge is already running, so your points count from the moment you register.`
    : `Anything you earn before Dec 12 doesn't count. Your plot starts at zero when the challenge opens.`;
  return `
    <div class="fc-two">
      <div class="fc-card">
        <h3>Plant your plot</h3>
        <p class="fc-muted">Free, and you can register any time. ${lateNote}</p>
        <div class="fc-form">
          <div class="fc-row">
            <label>First name<input id="fcFirst" type="text" maxlength="40" autocomplete="given-name"></label>
            <label>Last name<input id="fcLast" type="text" maxlength="40" autocomplete="family-name"></label>
          </div>
          <label>Email (the gift card goes here)<input id="fcEmail" type="email" maxlength="254" autocomplete="email" value="${esc(user?.email || "")}"></label>
          <input id="fcWebsite" type="text" tabindex="-1" autocomplete="off" class="fc-trap" aria-hidden="true">
          <label class="fc-check"><input id="fcAgree" type="checkbox"><span>I'm using my own real name and email, and I understand that shortcuts, cheating, or fake info means disqualification.</span></label>
          <div class="fc-msg" id="fcFormMsg" role="alert"></div>
          <button class="btn-primary" id="fcRegisterBtn" data-act="register">Plant my plot</button>
        </div>
      </div>
      <div class="fc-card">
        <h3>How it works</h3>
        <ol class="fc-steps">
          <li><b>Register</b> with your name and email.</li>
          <li><b>Study for real.</b> Videos, articles, activities, and practice questions earn XP as usual.</li>
          <li><b>Watch your plot grow</b> from seed to harvest as your challenge points climb.</li>
          <li><b>Top the board</b> by Jan 18 for the ${PRIZE}.</li>
        </ol>
        <div class="fc-stage-strip">${STAGES.map((s, i) => `<div class="fc-mini">${plotSvg(i)}<span>${s.name}</span></div>`).join("")}</div>
      </div>
    </div>`;
}

function trailHtml(points) {
  const cur = stageIndex(points);
  const next = STAGES[cur + 1];
  const pct = next ? Math.min(100, Math.round(((points - STAGES[cur].min) / (next.min - STAGES[cur].min)) * 100)) : 100;
  const sel = selectedStage == null ? cur : selectedStage;
  const st = STAGES[sel];
  const need = Math.max(0, st.min - points);

  const plots = STAGES.map((s, i) => `
    <button class="fc-plot ${points >= s.min ? "on" : "off"} ${i === cur ? "current" : ""} ${i === sel ? "picked" : ""}" data-act="stage" data-i="${i}" aria-label="${s.name}">
      ${plotSvg(i)}
      <span class="fc-plot-name">${s.name}</span>
      <span class="fc-plot-min">${s.min} pts</span>
    </button>`).join("");

  return `
    <div class="fc-card fc-trail">
      <div class="fc-trail-head">
        <div><div class="fc-kicker">Your plot</div><h3>${STAGES[cur].name}</h3></div>
        <div class="fc-bignum"><b>${Number(points).toLocaleString()}</b><span>challenge points</span></div>
      </div>
      <div class="fc-plots">${plots}</div>
      <div class="fc-info"><strong>${st.name}.</strong> ${st.note} ${
        need === 0 ? "You've reached this stage." : `${need.toLocaleString()} more points to get here.`}</div>
      <div class="fc-progress-row"><span>${next ? `Next: ${next.name} at ${next.min} points` : "Fully grown"}</span><span>${pct}%</span></div>
      <div class="fc-bar"><div style="width:${pct}%"></div></div>
    </div>`;
}

function weeksList() {
  const out = [];
  for (let i = 0; i * 7 < TOTAL_DAYS; i++) {
    const startDay = i * 7;
    const days = Math.min(7, TOTAL_DAYS - startDay);
    out.push({ i, startDay, days, start: START + startDay * DAY, end: START + (startDay + days) * DAY });
  }
  return out;
}
function currentWeekIndex() {
  const ph = phase();
  if (ph === "pre") return 0;
  if (ph === "ended") return weeksList().length - 1;
  return Math.min(weeksList().length - 1, Math.floor((Date.now() - START) / (7 * DAY)));
}

function questsHtml() {
  const weeks = weeksList();
  const w = weeks[selectedWeek == null ? currentWeekIndex() : selectedWeek];
  const es = windowEntries().filter(e => e.t >= w.start && e.t < w.end);
  const lessonTypes = ["video", "article", "activity", "quiz"];
  const quests = [
    { label: "Earn 150 points", goal: 150, now: es.reduce((s, e) => s + (e.xp || 0), 0) },
    { label: "Finish 3 different lessons", goal: 3, now: new Set(es.filter(e => lessonTypes.includes(e.type)).map(e => e.lessonId)).size },
    { label: `Study on ${Math.min(4, w.days)} different days`, goal: Math.min(4, w.days), now: new Set(es.map(e => Math.floor((e.t - START) / DAY))).size }
  ];

  const tabs = weeks.map(x => `
    <button class="fc-weektab ${x.i === w.i ? "active" : ""}" data-act="week" data-i="${x.i}">
      Week ${x.i + 1}<span>${dayLabel(x.startDay)}</span>
    </button>`).join("");

  return `
    <div class="fc-card">
      <div class="fc-kicker">Weekly goals</div>
      <h3>Harvest quests</h3>
      <p class="fc-muted">Just for fun. They don't add points, they keep you coming back each week.</p>
      <div class="fc-weektabs">${tabs}</div>
      <div class="fc-quests">${quests.map(q => {
        const done = q.now >= q.goal;
        const pct = Math.min(100, Math.round((q.now / q.goal) * 100));
        return `<div class="fc-quest ${done ? "done" : ""}">
          <div class="fc-quest-top"><span>${q.label}</span><span>${done ? icon("check") + " Done" : `${Math.min(q.now, q.goal)} / ${q.goal}`}</span></div>
          <div class="fc-bar"><div style="width:${pct}%"></div></div>
        </div>`;
      }).join("")}</div>
    </div>`;
}

function daysHtml() {
  const es = windowEntries();
  const perDay = new Array(TOTAL_DAYS).fill(0);
  es.forEach(e => { const i = Math.floor((e.t - START) / DAY); if (i >= 0 && i < TOTAL_DAYS) perDay[i] += e.xp || 0; });
  const nowIdx = phase() === "live" ? Math.floor((Date.now() - START) / DAY) : -1;
  const regMs = entry?.registeredAt?.toMillis ? entry.registeredAt.toMillis() : 0;

  const tiles = perDay.map((p, i) => {
    const lvl = p >= 200 ? 4 : p >= 100 ? 3 : p >= 50 ? 2 : p > 0 ? 1 : 0;
    const before = regMs && START + (i + 1) * DAY <= regMs;
    const future = Date.now() < START + i * DAY;
    return `<button class="fc-day l${lvl} ${i === nowIdx ? "today" : ""} ${before ? "before" : ""} ${future ? "future" : ""}" data-act="day" data-i="${i}" title="${dayLabel(i)}: ${p} points">
      <span>${dayLabel(i).replace(/^[A-Za-z]+ /, "")}</span></button>`;
  }).join("");

  const active = perDay.filter(p => p > 0).length;
  return `
    <div class="fc-card">
      <div class="fc-kicker">Your calendar</div>
      <h3>${active} active ${active === 1 ? "day" : "days"} so far</h3>
      <div class="fc-days">${tiles}</div>
      <div class="fc-info" id="fcDayInfo">Tap a day to see what you earned.</div>
    </div>`;
}

function showDay(i) {
  const el = document.getElementById("fcDayInfo");
  if (!el) return;
  const es = windowEntries().filter(e => Math.floor((e.t - START) / DAY) === i);
  const total = es.reduce((s, e) => s + (e.xp || 0), 0);
  el.innerHTML = es.length
    ? `<strong>${esc(dayLabel(i))}: ${total} points.</strong> ` +
      es.map(e => `${esc(TYPE_LABELS[e.type] || e.type || "Activity")} (+${Number(e.xp) || 0})`).join(", ") + "."
    : `<strong>${esc(dayLabel(i))}:</strong> nothing earned this day.`;
}

function boardHtml() {
  const me = user?.uid;
  const idx = board.findIndex(b => b.id === me);
  const row = (b, i) => `
    <div class="fc-lb-row ${b.id === me ? "you" : ""}">
      <div class="fc-lb-rank ${i < 3 ? "top" + (i + 1) : ""}">${i === 0 ? icon("trophy") : "#" + (i + 1)}</div>
      <div class="fc-lb-name">${esc(b.displayName || "Student")}${b.id === me ? " (You)" : ""}</div>
      <div class="fc-lb-pts"><b>${Number(b.points || 0).toLocaleString()}</b> pts</div>
    </div>`;

  const top = board.slice(0, 10).map(row).join("") || `<div class="fc-muted">No one on the board yet. Be the first.</div>`;
  let mine = "";
  if (idx >= 10) mine = `<div class="fc-lb-gap">Your rank: #${idx + 1} of ${board.length}</div>${row(board[idx], idx)}`;
  else if (idx >= 0) mine = `<div class="fc-lb-gap">You're #${idx + 1} of ${board.length}.</div>`;

  return `
    <div class="fc-card">
      <div class="fc-lb-head">
        <div><div class="fc-kicker">Challenge leaderboard</div><h3>Top 10</h3></div>
        <button class="admin-btn-sm ghost" data-act="refresh">Refresh</button>
      </div>
      ${top}${mine}
      <p class="fc-muted fc-tiebreak">Ties go to whoever reached the score first.</p>
    </div>`;
}

function rulesHtml() {
  return `
    <details class="fc-card fc-rules">
      <summary>${icon("shield")} Official rules</summary>
      <ul>
        <li><b>Free to enter.</b> Register with your real first name, last name, and email. Fake, spam, or disposable info is removed.</li>
        <li><b>Dates.</b> Points count from Dec 12 at 12:00 AM PT through Jan 18 at 11:59 PM PT. If you register after Dec 12, points count from the moment you register.</li>
        <li><b>What counts.</b> Only XP earned by actually doing the courses and activities. XP held for admin review counts after it's approved.</li>
        <li><b>Fair play.</b> Skipping through videos, rushing questions, scripts, multiple accounts, or tampering with the site means disqualification. Winners' activity is checked before any prize is sent.</li>
        <li><b>Prize.</b> The top verified finisher wins a ${PRIZE}, emailed to the address they registered with. Ties go to whoever reached the score first.</li>
        <li>Farm4Glass is not endorsed by or affiliated with DECA Inc.</li>
      </ul>
    </details>`;
}

function adminHtml() {
  if (!isAdminUser()) return "";
  let body = `<button class="admin-btn-sm" data-act="admin-load">Load registrations</button>`;
  if (adminError) body += `<div class="fc-msg">${esc(adminError)}</div>`;
  if (adminRows) {
    const rows = adminRows.map(r => `
      <div class="fc-admin-row ${r.disqualified ? "dq" : ""}">
        <span>${esc(r.firstName)} ${esc(r.lastName)}</span>
        <span>${esc(r.email)}</span>
        <span>${Number(r.points) || 0}</span>
        <span>${r.disqualified ? "Disqualified" : "Active"}</span>
        <span>${r.disqualified
          ? `<button class="admin-btn-sm ghost" data-act="reinstate" data-uid="${esc(r.uid)}">Reinstate</button>`
          : `<button class="admin-btn-sm danger" data-act="dq" data-uid="${esc(r.uid)}">Disqualify</button>`}</span>
      </div>`).join("");
    body = `
      <div class="fc-admin-bar">
        <button class="admin-btn-sm" data-act="admin-load">Reload</button>
        <button class="admin-btn-sm ghost" data-act="admin-csv">${icon("download")} Export CSV</button>
        <span class="fc-muted">${adminRows.length} registered</span>
      </div>
      <div class="fc-admin-row fc-admin-head"><span>Name</span><span>Email</span><span>Points</span><span>Status</span><span></span></div>
      ${rows || `<div class="fc-muted">No registrations yet.</div>`}
      <p class="fc-muted">Before sending the prize, open Admin &gt; Members &gt; Activity for the top finisher and check their time spent.</p>`;
  }
  return `<div class="fc-card fc-admin"><div class="fc-kicker">Admin</div><h3>Registrations</h3>${body}</div>`;
}

function render() {
  const el = root();
  if (!el) return;
  if (!loaded) { el.innerHTML = `<div class="admin-empty-state">Loading the challenge...</div>`; return; }
  if (loadError) { el.innerHTML = `<div class="admin-empty-state">${icon("alert")} ${esc(loadError)}</div>`; return; }

  let main;
  if (!entry) {
    main = registerHtml();
  } else if (entry.disqualified) {
    main = `<div class="fc-card"><h3>Your entry was disqualified</h3><p class="fc-muted">An admin removed this entry from the challenge. If you think that's a mistake, email farm4glass@gmail.com.</p></div>`;
  } else {
    main = `
      <div class="fc-two">${trailHtml(Number(entry.points) || 0)}${boardHtml()}</div>
      <div class="fc-two">${questsHtml()}${daysHtml()}</div>`;
  }

  el.innerHTML = `${heroHtml()}${main}${rulesHtml()}${adminHtml()}`;
  if (phase() !== "ended") startClock();
}

/* ---------- dashboard banner ---------- */
function renderBanner() {
  const el = document.getElementById("challengeBanner");
  if (!el) return;
  const ph = phase();
  if (!user || (ph === "ended" && !(entry && !entry.disqualified))) { el.innerHTML = ""; return; }

  let title, sub, cta;
  if (entry && !entry.disqualified) {
    const rank = board.findIndex(b => b.id === user.uid);
    title = ph === "pre" ? "You're registered for the Farm Challenge" : "Farm Challenge";
    sub = ph === "pre"
      ? `Opens ${ptFmt(START, { month: "short", day: "numeric" })}. Your plot is planted.`
      : `${Number(entry.points || 0).toLocaleString()} points${rank >= 0 ? ` · rank #${rank + 1}` : ""}`;
    cta = "Open my plot";
  } else if (ph === "pre") {
    const days = Math.max(1, Math.ceil((START - Date.now()) / DAY));
    title = "The Farm Challenge opens Dec 12";
    sub = `${days} ${days === 1 ? "day" : "days"} to go. Register free for a shot at a ${PRIZE}.`;
    cta = "Register";
  } else {
    title = "The Farm Challenge is live";
    sub = `Register free and compete for a ${PRIZE}. Closes Jan 18.`;
    cta = "Join now";
  }
  el.innerHTML = `
    <div class="fc-banner">
      <div><div class="fc-banner-title">${esc(title)}</div><div class="fc-banner-sub">${esc(sub)}</div></div>
      <button class="btn-primary" onclick="showTab('challenge')">${cta}</button>
    </div>`;
}

/* ---------- admin ---------- */
async function adminLoad() {
  if (!isAdminUser()) return;
  adminError = "";
  try {
    const snap = await getDocs(collection(db, "challengeEntries"));
    adminRows = snap.docs.map(d => d.data()).sort((a, b) => (b.points || 0) - (a.points || 0));
  } catch (e) {
    console.error(e);
    adminError = "Couldn't load registrations. Publish the new firestore.rules first.";
  }
  render();
}

async function adminSetDq(uid, dq) {
  if (!isAdminUser()) return;
  const row = adminRows?.find(r => r.uid === uid);
  if (!row) return;
  if (dq && !confirm(`Disqualify ${row.firstName} ${row.lastName}? They'll be removed from the leaderboard.`)) return;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "challengeEntries", uid), { disqualified: dq, updatedAt: serverTimestamp() });
    if (dq) batch.delete(doc(db, "challengeBoard", uid));
    else batch.set(doc(db, "challengeBoard", uid), {
      uid, displayName: boardName(row.firstName, row.lastName), points: row.points || 0, updatedAt: serverTimestamp()
    });
    await batch.commit();
    row.disqualified = dq;
    await loadBoard();
    render();
  } catch (e) {
    console.error(e);
    alert("Couldn't update that entry. Check the console.");
  }
}

function adminCsv() {
  if (!adminRows) return;
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = ["First name,Last name,Email,Points,Status"].concat(
    adminRows.map(r => [r.firstName, r.lastName, r.email, r.points || 0, r.disqualified ? "Disqualified" : "Active"].map(q).join(","))
  );
  const blob = new Blob([lines.join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "farm-challenge-registrations.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- events (one delegated listener) ---------- */
document.addEventListener("click", async (ev) => {
  const btn = ev.target.closest("#challenge [data-act]");
  if (!btn) return;
  const act = btn.dataset.act;
  const i = Number(btn.dataset.i);

  if (act === "register") return register();
  if (act === "stage") { selectedStage = i; return render(); }
  if (act === "week") { selectedWeek = i; return render(); }
  if (act === "day") return showDay(i);
  if (act === "refresh") { await loadBoard(); return render(); }
  if (act === "admin-load") return adminLoad();
  if (act === "admin-csv") return adminCsv();
  if (act === "dq") return adminSetDq(btn.dataset.uid, true);
  if (act === "reinstate") return adminSetDq(btn.dataset.uid, false);
});

/* ---------- lifecycle ---------- */
async function openChallenge() {
  loaded = false;
  loadError = "";
  render();
  try {
    await loadMine();
    await syncPoints();
    await loadBoard();
    loaded = true;
  } catch (e) {
    console.error("Couldn't load the Farm Challenge:", e);
    loaded = true;
    loadError = "Couldn't load the Farm Challenge. If you're the admin, publish the new firestore.rules and reload.";
  }
  if (tabActive()) render();
  renderBanner();
}

async function refreshQuietly() {
  if (!user) return;
  try {
    await loadMine();
    await syncPoints();
    if (tabActive()) { await loadBoard(); render(); }
    renderBanner();
  } catch (e) { /* the banner and tab will refresh next time */ }
}

const prevShowTab = window.showTab;
window.showTab = function (tabName) {
  if (typeof prevShowTab === "function") prevShowTab(tabName);
  if (tabName === "challenge") openChallenge();
  else stopClock();
  if (tabName === "dashboard") renderBanner();
};

onAuthStateChanged(auth, async (u) => {
  user = u;
  entry = null; userData = null; board = []; loaded = false; adminRows = null;
  if (!u) { renderBanner(); return; }
  try {
    await loadMine();
    await loadBoard();
    await syncPoints();
  } catch (e) {
    console.error("Challenge startup read failed:", e);
  }
  renderBanner();
});

// Every XP change re-renders the sidebar text, so watch it and re-sync.
(function watchXp() {
  const target = document.getElementById("saXp");
  if (!target) return;
  let timer;
  new MutationObserver(() => {
    const text = target.textContent;
    if (text === lastXpText) return;
    const firstRead = lastXpText === null;
    lastXpText = text;
    if (firstRead) return;
    clearTimeout(timer);
    timer = setTimeout(refreshQuietly, 1500);
  }).observe(target, { childList: true, characterData: true, subtree: true });
})();
