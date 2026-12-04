/* =========================================================================
   FARM4GLASS — KRILLION (DECA EDITION)
   -------------------------------------------------------------------------
   A rare-answer trivia game. Seven prompts, 25 seconds each, one answer per
   prompt. Every prompt has many right answers; the more students who give the
   same answer, the fewer meters it's worth.

   Self-contained, same pattern as farm-closet.js: loads after script.js,
   reuses its Firebase app, and wraps showTab. script.js needs no change.

   Firestore (see firestore.rules):
     krillionCounts/{promptId}__{answerKey}  { promptId, answerKey, n, playDay }
         live "how many students said this" counters. Only the Daily Dive
         writes them, once per student per day.
     krillionPlays/{uid}_{YYYY-MM-DD}        { uid, day, ids, unmatched, picks,
         score, displayName, chapter, hidden, at }
         one per student per day. Doubles as the daily leaderboard.
         "unmatched" holds answers that didn't match the list, so you can read
         them in the Firebase console and add real answers to the prompt bank.

   The daily reset happens at 8:00 AM Pacific time (America/Los_Angeles).

   Prompts live in krillion-prompts.js.
   ========================================================================= */

import { getApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, collection, getDocs, query, where, limit,
  writeBatch, increment, serverTimestamp, setDoc, deleteDoc
} from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

const app = getApp();
const auth = getAuth(app);
const db = getFirestore(app);

const ROUND_SIZE = 7;
const SECONDS = 25;
const MAX_METERS = ROUND_SIZE * 1000;

/* ------------------------------------------------------------------ utils */

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

// Flattens case, punctuation, and a leading article so "The Fed", "fed", and
// "FED!" are all the same thing.
function norm(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['\u2019`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(a|an|the) /, "");
}

function variants(n) {
  return [...new Set([n, n.replace(/s$/, ""), n.replace(/es$/, ""), n + "s"])];
}

function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

// The game "day" rolls over at 8:00 AM Pacific (PST in winter, PDT in summer).
// The name is kept as utcDay so every caller keeps working unchanged.
function utcDay(d = new Date()) {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(d).reduce((o, x) => (o[x.type] = x.value, o), {});

  // Pacific wall-clock time treated as UTC, then pushed back 8 hours so the
  // date only advances at 8 AM.
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return new Date(wall - 8 * 3600 * 1000).toISOString().slice(0, 10);
}

const ADMIN_EMAIL = "farm4glass@gmail.com";

// The day the game is actually on. Normally the 8 AM Pacific day, but the
// admin can "release" the next dive early by writing krillionConfig/current.
// Whichever is later wins, so the automatic reset still works afterward.
async function currentDay() {
  const auto = utcDay();
  try {
    const snap = await getDoc(doc(db, "krillionConfig", "current"));
    const data = snap.exists() ? snap.data() : null;
    const d = data ? data.day : null;
    if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
      if (data.exact === true) return d;   // admin pinned an exact day (can be in the past)
      if (d > auto) return d;              // early release: later day wins
    }
  } catch (e) { /* no override, use the automatic day */ }
  return auto;
}

function nextDayLabel(day) {
  return new Date(Date.parse(day + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);
}

function prevDayLabel(day) {
  return new Date(Date.parse(day + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, rnd) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function fmt(n) {
  return Number(n || 0).toLocaleString();
}

/* ---------------------------------------------------------------- prompts */

const PROMPTS = (window.KRILLION_PROMPTS || []).map(p => {
  const answers = p.a.map(row => {
    const [label, w, aliases] = row.split("|");
    return {
      label,
      key: slug(label),
      w: Number(w) || 1,
      forms: [label].concat(aliases ? aliases.split(";") : [])
    };
  });

  // normalized text -> answer index. A phrase that belongs to two answers is
  // marked -1 so it never silently credits the wrong one.
  const index = new Map();
  answers.forEach((a, i) => a.forms.forEach(f => {
    const k = norm(f);
    if (!k) return;
    if (index.has(k) && index.get(k) !== i) index.set(k, -1);
    else index.set(k, i);
  }));

  return { id: p.id, q: p.q, answers, index };
});
const PROMPT_BY_ID = new Map(PROMPTS.map(p => [p.id, p]));

function dailyPrompts(day) {
  const seed = [...day].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 2166136261);
  const order = shuffled(PROMPTS.map((_, i) => i), mulberry32(seed));
  return order.slice(0, ROUND_SIZE).map(i => PROMPTS[i]);
}

function freePrompts() {
  const order = shuffled(PROMPTS.map((_, i) => i), Math.random);
  return order.slice(0, ROUND_SIZE).map(i => PROMPTS[i]);
}

/* --------------------------------------------------------------- matching */

// -> { status: "blank" | "miss" | "ok", i }
function matchAnswer(p, raw) {
  const n = norm(raw);
  if (!n) return { status: "blank", i: -1 };

  for (const v of variants(n)) {
    if (p.index.has(v)) {
      const i = p.index.get(v);
      if (i >= 0) return { status: "ok", i };
    }
  }

  if (n.length >= 5) {
    // typos: 1 slip for short answers, 2 for long ones
    const maxD = n.length >= 10 ? 2 : 1;
    let best = -1, bestD = 99, tie = false;
    for (const [key, i] of p.index) {
      if (i < 0) continue;
      const d = lev(n, key, maxD);
      if (d > maxD) continue;
      if (d < bestD) { best = i; bestD = d; tie = false; }
      else if (d === bestD && i !== best) tie = true;
    }
    if (best >= 0 && !tie) return { status: "ok", i: best };

    // "price skimming strategy" still contains "price skimming"
    const padded = ` ${n} `;
    const hits = new Set();
    for (const [key, i] of p.index) {
      if (i >= 0 && key.length >= 5 && padded.includes(` ${key} `)) hits.add(i);
    }
    if (hits.size === 1) return { status: "ok", i: [...hits][0] };
  }

  return { status: "miss", i: -1 };
}

/* ---------------------------------------------------------------- scoring */

function counts(p, crowd) {
  const c = crowd[p.id] || {};
  return p.answers.map(a => a.w + (c[a.key] || 0));
}

// The most common answer is worth 50 m, the rarest approach 1,000 m.
function meters(p, crowd, i) {
  const cnt = counts(p, crowd);
  const rel = cnt[i] / Math.max(...cnt);
  return Math.round(50 + 950 * Math.pow(1 - rel, 1.5));
}

function tierOf(pts) {
  if (pts < 250) return { k: "common", label: "Common" };
  if (pts < 500) return { k: "uncommon", label: "Uncommon" };
  if (pts < 750) return { k: "rare", label: "Rare" };
  return { k: "deep", label: "Deep cut" };
}

function zoneOf(total) {
  if (total < 1500) return "The shallows";
  if (total < 3000) return "Open water";
  if (total < 4500) return "Deep water";
  if (total < 6000) return "The midnight zone";
  return "The abyss";
}

async function loadCrowd(ids) {
  const crowd = {};
  try {
    for (let i = 0; i < ids.length; i += 30) {
      const chunk = ids.slice(i, i + 30);
      const snap = await getDocs(query(collection(db, "krillionCounts"), where("promptId", "in", chunk)));
      snap.forEach(d => {
        const x = d.data();
        if (!crowd[x.promptId]) crowd[x.promptId] = {};
        crowd[x.promptId][x.answerKey] = Number(x.n) || 0;
      });
    }
  } catch (e) {
    console.error("Krillion: couldn't load live answer counts, using the starting weights only:", e);
  }
  return crowd;
}

/* ------------------------------------------------------------------ state */

let game = null;
let timer = null;
let homeToken = 0;

const mount = () => document.getElementById("krillionContent");

function clearTimer() {
  if (timer) { clearInterval(timer); timer = null; }
}

function abandon() {
  clearTimer();
  game = null;
}

/* ------------------------------------------------------------------- icons */

const ICON = {
  wave: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8c2.5 0 2.5 2 5 2s2.5-2 5-2 2.5 2 5 2 2.5-2 5-2"/><path d="M2 14c2.5 0 2.5 2 5 2s2.5-2 5-2 2.5 2 5 2 2.5-2 5-2"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>`,
  alert: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/></svg>`
};

/* -------------------------------------------------------------------- home */

async function renderHome() {
  clearTimer();
  game = null;
  const el = mount();
  const user = auth.currentUser;
  if (!el || !user) return;

  if (!PROMPTS.length) {
    el.innerHTML = `<div class="admin-empty-state">The prompt bank didn't load. Check that krillion-prompts.js is in the site folder and loads before krillion.js.</div>`;
    return;
  }

  const token = ++homeToken;
  el.innerHTML = `<div class="kr-loading">Loading today's dive...</div>`;
  const day = await currentDay();
  if (token !== homeToken || game) return;

  const [playR, boardR, mineR] = await Promise.allSettled([
    getDoc(doc(db, "krillionPlays", `${user.uid}_${day}`)),
    getDocs(query(collection(db, "krillionPlays"), where("day", "==", day), limit(300))),
    getDocs(query(collection(db, "krillionPlays"), where("uid", "==", user.uid), limit(120)))
  ]);
  if (token !== homeToken || game) return;

  const played = playR.status === "fulfilled" && playR.value.exists() ? playR.value.data() : null;
  const rulesDown = [playR, boardR, mineR].some(r => r.status === "rejected");
  if (rulesDown) console.error("Krillion: a read failed. Publish the updated firestore.rules.", [playR, boardR, mineR]);

  const board = boardR.status === "fulfilled"
    ? boardR.value.docs.map(d => d.data()).filter(x => !x.hidden).sort((a, b) => (b.score || 0) - (a.score || 0))
    : [];
  const mine = mineR.status === "fulfilled" ? mineR.value.docs.map(d => d.data()) : [];
  const scores = mine.map(x => Number(x.score) || 0);
  const best = scores.length ? Math.max(...scores) : 0;
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;

  const isAdminUser = (user.email || "").toLowerCase() === ADMIN_EMAIL;
  const myRank = board.findIndex(x => x.uid === user.uid);
  const rows = board.slice(0, 10).map((x, i) => `
    <div class="kr-row ${x.uid === user.uid ? "you" : ""}">
      <span class="kr-rank">${i + 1}</span>
      <span class="kr-who"><strong>${esc(x.displayName || "DECA Student")}</strong><em>${esc(x.chapter || "")}</em></span>
      <span class="kr-score">${fmt(x.score)} m</span>
    </div>`).join("");

  const rankLine = played && myRank >= 10
    ? `<div class="kr-row you"><span class="kr-rank">${myRank + 1}</span><span class="kr-who"><strong>You</strong></span><span class="kr-score">${fmt(played.score)} m</span></div>`
    : "";

  el.innerHTML = `
    <div class="kr-wrap">
      <section class="kr-hero">
        <div class="kr-hero-copy">
          <div class="kr-eyebrow">DECA edition</div>
          <h2>How deep can you dive?</h2>
          <p>Seven prompts, ${SECONDS} seconds each, one answer per prompt. Every prompt has lots of right answers, but the obvious ones are worth almost nothing. The rarer your answer, the more meters you earn, up to 1,000 per prompt.</p>
          <div class="kr-actions">
            ${played
              ? `<button class="kr-play" data-act="viewdaily">${ICON.wave} Today's result: ${fmt(played.score)} m</button>`
              : `<button class="kr-play" data-act="daily">${ICON.wave} Start today's dive</button>`}
            <button class="kr-ghost" data-act="free">Free dive</button>
          </div>
          <div class="kr-hero-note">${played
            ? "You've done today's dive. A fresh one drops at 8 AM Pacific. Free dives never run out."
            : "One scored dive a day, the same seven prompts for everyone. Free dives are practice and don't count."}</div>
        </div>
        <div class="kr-gauge" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
      </section>

      ${rulesDown ? `<div class="kr-notice">${ICON.alert} Couldn't reach the daily board. If you just added Krillion, publish the updated firestore.rules and reload.</div>` : ""}

      ${scores.length ? `
        <div class="kr-stats">
          <div class="kr-stat"><div class="kr-stat-num">${scores.length}</div><div class="kr-stat-lbl">Daily dives</div></div>
          <div class="kr-stat"><div class="kr-stat-num">${fmt(best)} m</div><div class="kr-stat-lbl">Deepest</div></div>
          <div class="kr-stat"><div class="kr-stat-num">${fmt(avg)} m</div><div class="kr-stat-lbl">Average</div></div>
        </div>` : ""}

      <section class="widget kr-board">
        <div class="widget-header"><span>Today's deepest divers</span><span class="widget-badge">${esc(day)}</span></div>
        ${rows || `<div class="admin-empty-state">Nobody has finished today's dive yet. Be the first.</div>`}
        ${rankLine}
      </section>

      <details class="widget kr-how">
        <summary>How scoring works</summary>
        <p>Every accepted answer has a rarity. The most common answer to a prompt earns 50 m. The rarest ones earn close to 1,000 m. A blank answer, or one that isn't a recognized answer, earns nothing.</p>
        <p>Rarity starts from our estimate of what students say, then shifts toward what Farm4Glass students actually answered in their daily dives. Spelling is forgiven, so "price skimming" and "prise skiming" both count.</p>
        <p>Every answer you give is also something to learn: when the dive ends you can see every accepted answer for each prompt.</p>
      </details>

      ${isAdminUser ? `
      <section class="widget kr-admin">
        <div class="widget-header"><span>Admin: release controls</span><span class="widget-badge">${esc(day)}</span></div>
        <p>The game is on <strong>${esc(day)}</strong>. "Release next dive" moves everyone to a fresh set of seven prompts and an empty board right now. The 8 AM Pacific reset keeps working after that.</p>
        <div class="kr-actions">
          <button class="kr-play" data-act="release" data-day="${esc(day)}">Release next dive</button>
          <button class="kr-ghost" data-act="backday" data-day="${esc(day)}">Go back one day</button>
          <button class="kr-ghost" data-act="unrelease">Back to automatic</button>
        </div>
        <div class="kr-actions" style="margin-top:10px">
          <input type="date" id="krPickDay" value="${esc(day)}">
          <button class="kr-ghost" data-act="setday">Set this exact day</button>
        </div>
        <p>"Go back one day" and "Set this exact day" pin the game to that date and pause the 8 AM reset until you click "Back to automatic".</p>
      </section>` : ""}

      <div class="kr-disclaimer">An unofficial, fan-made game inspired by the daily trivia game Krillion. Not affiliated with Krillion or with DECA Inc.</div>
    </div>
  `;
}

async function releaseNext(day) {
  const next = nextDayLabel(day);
  if (!confirm(`Release the next dive now? Everyone moves to ${next}.`)) return;
  try {
    await setDoc(doc(db, "krillionConfig", "current"), {
      day: next, by: auth.currentUser?.email || "", at: serverTimestamp()
    });
    window.f4gNotice && window.f4gNotice("Released", `Krillion is now on ${next}.`);
  } catch (e) {
    console.error("Krillion: couldn't release the next dive. Publish the updated firestore.rules:", e);
    alert("Couldn't release. Check that the updated firestore.rules are published.");
    return;
  }
  renderHome();
}

async function pinDay(day, msg) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return alert("Pick a valid date.");
  if (!confirm(msg)) return;
  try {
    await setDoc(doc(db, "krillionConfig", "current"), {
      day, exact: true, by: auth.currentUser?.email || "", at: serverTimestamp()
    });
    window.f4gNotice && window.f4gNotice("Day set", `Krillion is now on ${day}.`);
  } catch (e) {
    console.error("Krillion: couldn't set the day. Publish the updated firestore.rules:", e);
    alert("Couldn't set the day. Check that the updated firestore.rules are published.");
    return;
  }
  renderHome();
}

async function clearRelease() {
  if (!confirm("Go back to the automatic 8 AM Pacific schedule?")) return;
  try {
    await deleteDoc(doc(db, "krillionConfig", "current"));
  } catch (e) {
    console.error("Krillion: couldn't clear the release:", e);
    alert("Couldn't clear it. Check that the updated firestore.rules are published.");
    return;
  }
  renderHome();
}

/* -------------------------------------------------------------------- play */

async function startGame(mode) {
  const user = auth.currentUser;
  if (!user) return;
  const el = mount();
  if (!el) return;

  el.innerHTML = `<div class="kr-loading">Diving in...</div>`;
  const day = await currentDay();
  const prompts = mode === "daily" ? dailyPrompts(day) : freePrompts();

  const crowd = await loadCrowd(prompts.map(p => p.id));
  if (!document.getElementById("krillion")?.classList.contains("active")) return;

  game = { mode, day, prompts, crowd, step: 0, picks: [], deadline: 0, locked: false };
  renderQuestion();
}

function renderQuestion() {
  const g = game;
  const el = mount();
  if (!g || !el) return;
  const p = g.prompts[g.step];

  const dots = g.prompts.map((_, i) =>
    `<span class="kr-dot ${i < g.step ? "done" : i === g.step ? "now" : ""}"></span>`).join("");

  el.innerHTML = `
    <div class="kr-wrap">
      <section class="kr-stage">
        <div class="kr-stage-top">
          <span>${g.mode === "daily" ? "Daily dive" : "Free dive"}</span>
          <span>Prompt ${g.step + 1} of ${ROUND_SIZE}</span>
        </div>
        <div class="kr-dots">${dots}</div>
        <h2 class="kr-prompt">${esc(p.q)}</h2>
        <div class="kr-timer"><div class="kr-timer-fill" id="krFill"></div></div>
        <div class="kr-time" id="krTime">${SECONDS}</div>
        <div class="kr-entry">
          <input id="krInput" type="text" maxlength="60" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Type your answer">
          <button class="btn-primary" data-act="submit">Lock it in</button>
        </div>
        <div class="kr-entry-sub">
          <button class="kr-link" data-act="skip">Skip this one</button>
          <span>Press Enter to lock in</span>
        </div>
      </section>
    </div>
  `;

  g.locked = false;
  g.deadline = Date.now() + SECONDS * 1000;
  clearTimer();
  timer = setInterval(tick, 100);
  tick();
  document.getElementById("krInput")?.focus();
}

function tick() {
  const g = game;
  if (!g) return clearTimer();
  const left = Math.max(0, g.deadline - Date.now());
  const fill = document.getElementById("krFill");
  const time = document.getElementById("krTime");
  if (fill) {
    fill.style.width = `${(left / (SECONDS * 1000)) * 100}%`;
    fill.classList.toggle("low", left <= 8000);
  }
  if (time) time.textContent = String(Math.ceil(left / 1000));
  if (left <= 0) submit();
}

function submit() {
  const g = game;
  if (!g || g.locked) return;
  g.locked = true;
  clearTimer();

  const p = g.prompts[g.step];
  const raw = (document.getElementById("krInput")?.value || "").trim().slice(0, 60);
  const m = matchAnswer(p, raw);
  const pts = m.status === "ok" ? meters(p, g.crowd, m.i) : 0;
  g.picks.push({ pid: p.id, i: m.i, pts, status: m.status, raw });

  g.step++;
  if (g.step < ROUND_SIZE) renderQuestion();
  else finish();
}

/* ----------------------------------------------------------------- results */

async function finish() {
  const g = game;
  if (!g) return;
  const result = {
    mode: g.mode, day: g.day, prompts: g.prompts, crowd: g.crowd,
    picks: g.picks, total: g.picks.reduce((s, x) => s + x.pts, 0),
    saved: g.mode === "daily" ? "pending" : null
  };
  lastResult = result;
  renderResults(result);
  if (g.mode === "daily") await saveDaily(result);
}

let lastResult = null;

async function saveDaily(result) {
  const user = auth.currentUser;
  if (!user) return;
  setSaveNote("pending");

  try {
    let u = {};
    try {
      const snap = await getDoc(doc(db, "users", user.uid));
      if (snap.exists()) u = snap.data();
    } catch (e) { /* the play still saves with a fallback name */ }

    const batch = writeBatch(db);
    const ids = [];
    const unmatched = [];

    result.picks.forEach(pk => {
      const p = PROMPT_BY_ID.get(pk.pid);
      if (pk.status === "ok") {
        const answer = p.answers[pk.i];
        const id = `${p.id}__${answer.key}`;
        ids.push(id);
        batch.set(doc(db, "krillionCounts", id), {
          promptId: p.id, answerKey: answer.key, n: increment(1), playDay: result.day
        }, { merge: true });
      } else if (pk.status === "miss" && pk.raw) {
        unmatched.push(`${p.id}: ${pk.raw}`.slice(0, 90));
      }
    });

    const clean = (s, max) => String(s || "").replace(/[<>]/g, "").trim().slice(0, max);
    batch.set(doc(db, "krillionPlays", `${user.uid}_${result.day}`), {
      uid: user.uid,
      day: result.day,
      ids,
      unmatched,
      picks: result.picks.map(pk => ({
        p: pk.pid,
        a: pk.status === "ok" ? PROMPT_BY_ID.get(pk.pid).answers[pk.i].key : null,
        pts: pk.pts
      })),
      score: result.total,
      displayName: clean(u.displayName || user.displayName, 60) || "DECA Student",
      chapter: clean(u.chapter, 80),
      hidden: !!u.hiddenFromLeaderboard,
      at: serverTimestamp()
    });

    await batch.commit();
    result.saved = "ok";
    setSaveNote("ok");
  } catch (e) {
    console.error("Krillion: couldn't save the daily dive. Check that the updated firestore.rules are published:", e);
    result.saved = "error";
    setSaveNote("error");
  }
}

function setSaveNote(state) {
  const el = document.getElementById("krSaveNote");
  if (!el) return;
  if (state === "ok") {
    el.className = "kr-save ok";
    el.textContent = "Saved. You're on today's board.";
  } else if (state === "error") {
    el.className = "kr-save bad";
    el.innerHTML = `${ICON.alert} Couldn't save this dive, so it isn't on the board yet. <button class="kr-link" data-act="retry">Try again</button>`;
  } else {
    el.className = "kr-save";
    el.textContent = "Saving your dive...";
  }
}

function renderResults(r) {
  const el = mount();
  if (!el) return;

  const deep = r.picks.filter(x => x.status === "ok" && tierOf(x.pts).k === "deep").length;
  const pct = Math.min(100, (r.total / MAX_METERS) * 100);

  const cards = r.picks.map((pk, n) => {
    const p = PROMPT_BY_ID.get(pk.pid);
    if (!p) return "";
    const ok = pk.status === "ok" && pk.i >= 0;
    const tier = ok ? tierOf(pk.pts) : null;

    const order = p.answers
      .map((a, i) => ({ a, i, c: counts(p, r.crowd)[i] }))
      .sort((x, y) => y.c - x.c);
    const all = order.map(o => `
      <li class="${ok && o.i === pk.i ? "mine" : ""}">
        <span>${esc(o.a.label)}</span><span>${fmt(meters(p, r.crowd, o.i))} m</span>
      </li>`).join("");

    let line;
    if (ok) {
      const said = pk.raw && norm(pk.raw) !== norm(p.answers[pk.i].label)
        ? `You said "${esc(pk.raw)}", counted as <strong>${esc(p.answers[pk.i].label)}</strong>`
        : `<strong>${esc(p.answers[pk.i].label)}</strong>`;
      line = said;
    } else if (pk.status === "miss") {
      line = `"${esc(pk.raw)}" wasn't on our list${r.mode === "daily" ? ". It's been saved so the team can check it and add it if it was valid." : "."}`;
    } else {
      line = "No answer";
    }

    return `
      <article class="kr-card ${tier ? "t-" + tier.k : "t-none"}">
        <div class="kr-card-head">
          <span class="kr-card-n">${n + 1}</span>
          <span class="kr-card-q">${esc(p.q)}</span>
          <span class="kr-card-pts">${fmt(pk.pts)} m</span>
        </div>
        <div class="kr-card-body">
          <div class="kr-card-ans">${line}</div>
          ${tier ? `<span class="kr-chip t-${tier.k}">${tier.label}</span>` : ""}
        </div>
        <details class="kr-all">
          <summary>All accepted answers (${p.answers.length})</summary>
          <ul>${all}</ul>
        </details>
      </article>`;
  }).join("");

  el.innerHTML = `
    <div class="kr-wrap">
      <section class="kr-hero kr-hero-result">
        <div class="kr-hero-copy">
          <div class="kr-eyebrow">${r.mode === "daily" ? `Daily dive · ${esc(r.day)}` : "Free dive"}</div>
          <div class="kr-total">${fmt(r.total)}<span> m</span></div>
          <div class="kr-zone">${zoneOf(r.total)} · ${deep} deep ${deep === 1 ? "cut" : "cuts"}</div>
          <div class="kr-depthbar"><div style="width:${pct}%"></div></div>
          <div class="kr-depth-scale"><span>0</span><span>${fmt(MAX_METERS)} m</span></div>
          ${r.mode === "daily" ? `<div class="kr-save" id="krSaveNote"></div>` : ""}
          <div class="kr-actions">
            <button class="kr-play" data-act="free">Dive again (free)</button>
            <button class="kr-ghost" data-act="copy">${ICON.copy} Copy result</button>
            <button class="kr-ghost" data-act="home">Back</button>
          </div>
        </div>
      </section>
      <div class="kr-cards">${cards}</div>
      <div class="kr-disclaimer">An unofficial, fan-made game inspired by the daily trivia game Krillion. Not affiliated with Krillion or with DECA Inc.</div>
    </div>
  `;

  if (r.mode === "daily" && r.saved) setSaveNote(r.saved);
}

// Today's saved dive, rebuilt from what was stored.
async function viewDaily() {
  const user = auth.currentUser;
  const el = mount();
  if (!user || !el) return;
  el.innerHTML = `<div class="kr-loading">Loading your dive...</div>`;

  try {
    const day = await currentDay();
    const snap = await getDoc(doc(db, "krillionPlays", `${user.uid}_${day}`));
    if (!snap.exists()) return renderHome();
    const d = snap.data();

    const prompts = (d.picks || []).map(pk => PROMPT_BY_ID.get(pk.p)).filter(Boolean);
    const crowd = await loadCrowd(prompts.map(p => p.id));
    const picks = (d.picks || []).map(pk => {
      const p = PROMPT_BY_ID.get(pk.p);
      const i = p && pk.a ? p.answers.findIndex(a => a.key === pk.a) : -1;
      return { pid: pk.p, i, pts: Number(pk.pts) || 0, status: i >= 0 ? "ok" : "miss", raw: "" };
    });

    const result = { mode: "daily", day, prompts, crowd, picks, total: Number(d.score) || 0, saved: "ok" };
    lastResult = result;
    renderResults(result);
  } catch (e) {
    console.error("Krillion: couldn't load today's saved dive:", e);
    renderHome();
  }
}

function copyResult() {
  const r = lastResult;
  if (!r) return;
  const deep = r.picks.filter(x => x.status === "ok" && tierOf(x.pts).k === "deep").length;
  const text = `Farm4Glass Krillion (DECA edition)${r.mode === "daily" ? " " + r.day : ""}\n${fmt(r.total)} m, ${deep} deep ${deep === 1 ? "cut" : "cuts"}\nfarm4glass.com`;
  const done = () => window.f4gNotice && window.f4gNotice("Copied", "Your result is on the clipboard.");
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => alert(text));
  } else {
    alert(text);
  }
}

/* ------------------------------------------------------------------ events */

function wire() {
  const el = mount();
  if (!el || el.dataset.krWired) return;
  el.dataset.krWired = "1";

  el.addEventListener("click", e => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === "daily") startGame("daily");
    else if (act === "free") startGame("free");
    else if (act === "viewdaily") viewDaily();
    else if (act === "submit") submit();
    else if (act === "skip") { const i = document.getElementById("krInput"); if (i) i.value = ""; submit(); }
    else if (act === "release") releaseNext(btn.dataset.day || utcDay());
    else if (act === "unrelease") clearRelease();
    else if (act === "backday") { const d = prevDayLabel(btn.dataset.day || utcDay()); pinDay(d, `Move everyone back to ${d}?`); }
    else if (act === "setday") { const d = (document.getElementById("krPickDay") || {}).value; pinDay(d, `Pin the game to ${d}?`); }
    else if (act === "copy") copyResult();
    else if (act === "home") renderHome();
    else if (act === "retry" && lastResult) saveDaily(lastResult);
  });

  el.addEventListener("keydown", e => {
    if (e.key === "Enter" && e.target && e.target.id === "krInput") {
      e.preventDefault();
      submit();
    }
  });
}

/* ------------------------------------------------------------------ wiring */

const prevShowTab = window.showTab;
window.showTab = function (tabName) {
  if (typeof prevShowTab === "function") prevShowTab(tabName);
  if (tabName === "krillion") {
    wire();
    if (!game) renderHome();
  } else if (game) {
    abandon();
  }
};

onAuthStateChanged(auth, user => {
  if (!user) {
    abandon();
    lastResult = null;
  }
});
