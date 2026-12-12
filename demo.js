/* Farm4Glass demo mode. Deliberately reads NOTHING from Firestore and holds no
   locked content: locked cards are titles only. The markup and class names
   mirror script.js so the portal's own stylesheets style everything. */

const ICONS = {
  play: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="10,8 16,12 10,16" fill="currentColor" stroke="none"/></svg>`,
  quiz: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 9h.01M8 13h.01M8 17h.01"/><path d="M12 9h5M12 13h5M12 17h5"/></svg>`,
  book: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  users: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  flame: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c1 3-2 4-2 7a4 4 0 0 0 8 0c0-1-.3-2-1-3 2 1 3 3 3 6a6 6 0 0 1-12 0c0-4 2-5 4-10z"/></svg>`,
  flag: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3v18"/><path d="M5 4h11l-2 4 2 4H5"/></svg>`,
  star: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12,3 14.7,9.2 21.5,9.8 16.4,14.3 17.9,21 12,17.4 6.1,21 7.6,14.3 2.5,9.8 9.3,9.2"/></svg>`,
  award: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M9 13.5 7 22l5-3 5 3-2-8.5"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v4a4 4 0 0 1-8 0V4z"/><path d="M8 4H4v2a4 4 0 0 0 4 4"/><path d="M16 4h4v2a4 4 0 0 1-4 4"/><path d="M10 15h4v3h-4z"/><path d="M8 21h8"/></svg>`,
  medal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="15" r="6"/><path d="M9 10 6 3M15 10l3-7M9 4h6"/></svg>`,
  zap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13,2 3,14 11,14 9,22 21,10 13,10" fill="currentColor" stroke="none"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>`,
  bookmark: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4V3z"/></svg>`,
  file: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z"/><path d="M14 2v5h5"/><path d="M9 13h6M9 17h6"/></svg>`
};
const icon = name => `<span class="icon-svg">${ICONS[name] || ""}</span>`;

const BADGES = [
  ["First Hay Bale", "flag"], ["Barn Burner", "flame"], ["Monthly Moo", "star"], ["Top Rooster", "award"],
  ["Harvest Hero", "trophy"], ["Field Hand", "quiz"], ["Ranch Legend", "medal"], ["Top of the Pasture", "zap"]
];

const MARKETING_UNITS = ["Business Law", "Communications", "Customer Relations", "Economics", "Emotional Intelligence",
  "Channel Management", "Market Planning", "Pricing", "Promotion", "Selling"];

const COURSES = [
  { id: "marketing", title: "Marketing", color: "#167db5", open: true, units: MARKETING_UNITS.length,
    description: "Marketing cluster exam prep: video lessons and practice questions for every unit." },
  { id: "finance", title: "Finance", color: "#0f9d8a", description: "Finance cluster exam prep, unit by unit." },
  { id: "hospitality", title: "Hospitality and Tourism", color: "#e07a2f", description: "Hospitality and Tourism cluster exam prep, unit by unit." },
  { id: "business-management", title: "Business Management", color: "#6a5acd", description: "Business Management cluster exam prep, unit by unit." },
  { id: "entrepreneurship", title: "Entrepreneurship", color: "#d6457a", description: "Entrepreneurship cluster exam prep, unit by unit." },
  { id: "business-admin-core", title: "Business Administration Core", color: "#2a5f8f", description: "Business Administration Core exam prep, unit by unit." },
  { id: "pfl", title: "Personal Financial Literacy", color: "#4a9b3f", description: "Personal Financial Literacy exam prep, unit by unit." }
];

const CATEGORIES = ["All Courses", "Cluster Exams", "Principles of Business Administration Events", "Individual Series Events",
  "Team Decision Making Events", "Personal Financial Literacy Event", "Business Operations Research Events",
  "Project Management Events", "Entrepreneurship Events", "Integrated Marketing Campaign Events",
  "Professional Selling and Consulting Events", "Stock Market Game", "Virtual Business Challenge", "Branding & Design"];

const RP_EVENTS = [
  ["Principles of Marketing (PMK)", "Principles of Business Administration Events"],
  ["Marketing Communications Series (MCS)", "Individual Series Events"],
  ["Sports and Entertainment Marketing Series (SEM)", "Individual Series Events"],
  ["Food Marketing Series (FMS)", "Individual Series Events"],
  ["Business Services Marketing Series (BSM)", "Individual Series Events"],
  ["Marketing Management (MTDM)", "Team Decision Making Events"]
];
const EXAM_CLUSTERS = ["Business Administration Core", "Business Management + Administration", "Entrepreneurship", "Finance",
  "Hospitality + Tourism", "Marketing", "Personal Financial Literacy"];

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- lock modal ----------
window.demoLock = function (name) {
  $("lockTitle").textContent = `Unlock ${name}`;
  $("lockModal").classList.remove("hidden");
};
$("lockClose").onclick = () => $("lockModal").classList.add("hidden");
$("lockModal").addEventListener("click", e => { if (e.target === $("lockModal")) $("lockModal").classList.add("hidden"); });

// ---------- tabs ----------
const LABELS = { speakers: "Guest Speakers", planner: "Study Planner", profile: "Profile", analytics: "Analytics",
  closet: "Farm Closet", cards: "Farm Cards", challenge: "Farm Challenge", krillion: "Krillion", games: "Games",
  leaderboard: "Leaderboard", calendar: "Calendar", blog: "Blog" };
const OPEN_TABS = ["dashboard", "courses", "lessonView", "roleplays", "practiceExams"];

window.showTab = function (tab) {
  if (!OPEN_TABS.includes(tab)) return demoLock(LABELS[tab] || tab);
  document.querySelectorAll(".tab-content").forEach(el => { el.classList.remove("active"); el.classList.add("hidden"); });
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
  const el = $(tab);
  el.classList.add("active"); el.classList.remove("hidden");
  $(`nav-${tab}`)?.classList.add("active");
  $("sidebar").classList.remove("open");
  window.scrollTo({ top: 0 });
};
window.toggleSidebar = () => $("sidebar").classList.toggle("open");

// ---------- dashboard ----------
function pastureRow(c) {
  const row = document.createElement("div");
  row.className = "pasture-row";
  row.onclick = () => c.open ? openCourse() : demoLock(c.title);
  row.innerHTML = `
    <div class="pasture-icon" style="background:${c.color}22;color:${c.color};">${icon("book")}</div>
    <div class="pasture-info">
      <div class="pasture-title">${c.title}</div>
      <div class="pasture-pct">${c.open ? `${c.units} units · not started` : "Cluster exam course · not started"}</div>
      <div class="pasture-bar-outer"><div class="pasture-bar-inner" style="width:0%;background:${c.color};"></div></div>
    </div>
    <div class="pasture-arrow">Start ›</div>`;
  return row;
}
COURSES.slice(0, 4).forEach(c => $("featuredCourses").appendChild(pastureRow(c)));

const todayIdx = (new Date().getDay() + 6) % 7;
$("streakDays").innerHTML = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => `
  <div class="streak-day"><div class="streak-circle ${i === todayIdx ? "today" : ""}">${d[0]}</div><div class="streak-day-label">${d}</div></div>`).join("");

$("dashBadges").innerHTML = BADGES.map(([name, ic]) => `
  <div class="badge-item"><div class="badge-icon-wrap locked">${icon(ic)}</div><div class="badge-name">${name}</div></div>`).join("");

// ---------- course catalog ----------
let activeCat = "All Courses";
$("categoryFilters").innerHTML = CATEGORIES.map(c => `<button class="cat-btn ${c === "All Courses" ? "active" : ""}">${esc(c)}</button>`).join("");
$("categoryFilters").addEventListener("click", e => {
  const b = e.target.closest(".cat-btn");
  if (!b) return;
  if (!["All Courses", "Cluster Exams"].includes(b.textContent)) return demoLock(b.textContent);
  document.querySelectorAll("#categoryFilters .cat-btn").forEach(x => x.classList.remove("active"));
  b.classList.add("active");
  activeCat = b.textContent;
  filterCourses();
});

window.filterCourses = function () {
  const q = $("courseSearch").value.toLowerCase();
  renderCourses(COURSES.filter(c => c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)));
};

function renderCourses(list) {
  const grid = $("courseGrid");
  grid.innerHTML = "";
  list.forEach(c => {
    const card = document.createElement("div");
    card.className = "course-card-new";
    card.onclick = () => c.open ? openCourse() : demoLock(c.title);
    card.innerHTML = `
      <div class="cc-body">
        <div class="cc-icon" style="background:${c.color}22;color:${c.color};">${icon("book")}</div>
        <div class="cc-title">${c.title}</div>
        <div class="cc-desc">${c.description}</div>
        <div class="cc-meta">
          <span>${c.open ? `${c.units} units` : "Cluster exam"}</span>
          <span>Self-paced</span>
        </div>
        <div class="cc-progress-bar"><div class="cc-progress-fill" style="width:0%;background:${c.color};"></div></div>
        <div class="cc-footer">
          <span class="cc-pct">0% complete</span>
          <span class="cc-start">${c.open ? "Start Learning" : "Locked"} ›</span>
        </div>
      </div>`;
    grid.appendChild(card);
  });
  if (!list.length) grid.innerHTML = `<div class="lb-loading">No courses match "${esc($("courseSearch").value.trim())}".</div>`;
}
renderCourses(COURSES);

// ---------- Marketing course: unit list ----------
window.openCourse = function () {
  showTab("lessonView");
  const rows = MARKETING_UNITS.map((title, i) => i === 0 ? `
    <div class="lesson-row unit-row" onclick="openUnit()">
      <div class="lr-status pending">1</div>
      <div class="lr-info">
        <div class="lr-title">Unit 1: ${title}</div>
        <div class="unit-chips"><span class="unit-chip">Video</span><span class="unit-chip">Practice questions</span><span class="unit-chip">Article</span></div>
      </div>
      <button class="bookmark-btn" onclick="event.stopPropagation(); demoLock('Bookmarks')" title="Bookmark this unit">${icon("bookmark")}</button>
      <span class="lr-xp">+75 XP</span>
      <span class="lr-arrow">›</span>
    </div>` : `
    <div class="lesson-row unit-row coming-soon" onclick="demoLock('Unit ${i + 1}: ${title}')">
      <div class="lr-status pending">${i + 1}</div>
      <div class="lr-info">
        <div class="lr-title">Unit ${i + 1}: ${title}</div>
        <div class="unit-chips"><span class="unit-chip soon">Create a free account to unlock</span></div>
      </div>
      <span class="lr-soon">Locked</span>
    </div>`).join("");

  $("lessonViewContent").innerHTML = `
    <div class="lesson-view-wrap">
      <div class="lv-back" onclick="showTab('courses')">← Back to Courses</div>
      <div class="lv-header">
        <h1>Marketing</h1>
        <div class="lv-desc">${COURSES[0].description}</div>
      </div>
      <div class="lessons-list">${rows}</div>
    </div>`;
  window.scrollTo({ top: 0 });
};

// ---------- Marketing Unit 1 ----------
let unitTab = "video";
window.openUnit = function () {
  showTab("lessonView");
  unitTab = "video";
  $("lessonViewContent").innerHTML = `
    <div class="unit-view-wrap">
      <div class="lv-back" onclick="openCourse()">← Marketing</div>
      <div class="unit-view-head">
        <h1>Unit 1: Business Law</h1>
        <div class="unit-view-meta">3 parts · 75 XP total</div>
      </div>
      <div class="unit-tabs" id="unitTabs" role="tablist"></div>
      <div class="unit-pane" id="unitPane"></div>
    </div>`;
  renderUnit();
  window.scrollTo({ top: 0 });
};
window.switchUnitTab = function (tab) {
  if (tab !== "video") return demoLock(tab === "practice" ? "Practice questions" : "Articles");
  unitTab = tab; renderUnit();
};
function renderUnit() {
  $("unitTabs").innerHTML = [["video", "Video", "play"], ["practice", "Practice questions", "quiz"], ["article", "Article", "file"]]
    .map(([k, label, ic]) => `
      <button class="unit-tab ${k === unitTab ? "active" : ""}" role="tab" aria-selected="${k === unitTab}" onclick="switchUnitTab('${k}')">
        ${icon(ic)}<span>${label}</span>
      </button>`).join("");
  $("unitPane").innerHTML = `
    <div class="video-container">
      <iframe src="https://www.youtube-nocookie.com/embed/_eWk3tz2KmE" title="Business Law video lesson" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe>
    </div>
    <div class="vl-info">
      <div class="vl-meta">Video lesson · 10 min · +25 XP on completion</div>
      <button class="complete-btn" onclick="demoLock('XP and progress tracking')">Mark as Complete (+25 XP)</button>
    </div>`;
}

// ---------- roleplays ----------
(function () {
  const cards = RP_EVENTS.map(([name, cat]) => `
    <div class="course-card-new rp-event-card" onclick="demoLock('Practice roleplays')">
      <div class="cc-body">
        <div class="cc-icon rp-event-icon">${icon("users")}</div>
        <div class="cc-title">${name}</div>
        <div class="cc-desc">${cat}</div>
        <div class="cc-footer"><span class="cc-pct">Practice roleplays</span><span class="cc-start">Locked ›</span></div>
      </div>
    </div>`).join("");
  $("roleplaysContent").innerHTML = `
    <div class="demo-scenario">
      <h3>Preview roleplay</h3>
      <p><b>You are a promotions assistant for a minor league team. Weeknight attendance is half of weekends.</b></p>
      <ol><li>Explain the nature of promotion.</li><li>Identify the target market.</li><li>Describe promotional mix elements.</li></ol>
      <div class="demo-prep">Preparation time: 10:00</div>
      <button class="btn-primary" onclick="demoLock('Timed roleplays')">Start roleplay (locked)</button>
    </div>
    <div class="rp-search-wrap">
      <span class="rp-search-icon">${icon("search")}</span>
      <input type="text" placeholder="Search competitive events (e.g. Retail Merchandising, RMS)..." onfocus="demoLock('Roleplay search')">
    </div>
    <div class="course-grid">${cards}</div>`;
})();

// ---------- practice exams ----------
$("practiceExamsContent").innerHTML = `<div class="course-grid">${EXAM_CLUSTERS.map(c => `
  <button class="course-card-new" style="text-align:left;border:0;cursor:pointer;" onclick="demoLock('Practice exams')">
    <div class="cc-body">
      <div class="cc-icon">${icon("book")}</div>
      <div class="cc-title">${c}</div>
      <div class="cc-footer"><span class="cc-pct">3 levels · 5 exams each</span><span class="cc-start">Locked ›</span></div>
    </div>
  </button>`).join("")}</div>`;

// ---------- sign-up ----------
let signup = () => { location.href = "./"; };   // used if Firebase can't load
document.addEventListener("click", e => { if (e.target.closest("[data-signup]")) signup(); });

// Same project and persistence as script.js, so the sign-in carries over.
try {
  const V = "https://www.gstatic.com/firebasejs/12.17.0/";
  const { initializeApp } = await import(V + "firebase-app.js");
  const A = await import(V + "firebase-auth.js");
  const app = initializeApp({
    apiKey: "AIzaSyBbx0tdGbQBeUmWnTMHdipSLPrp6zo6n6c",
    authDomain: "farm4glass-142b7.firebaseapp.com",
    projectId: "farm4glass-142b7",
    appId: "1:1080688954531:web:334be5bdfae4d338e74316"
  });
  const auth = A.initializeAuth(app, {
    persistence: [A.browserLocalPersistence, A.browserSessionPersistence],
    popupRedirectResolver: A.browserPopupRedirectResolver
  });
  const provider = new A.GoogleAuthProvider();
  signup = async () => {
    if (auth.currentUser) { location.href = "./"; return; }
    try {
      await A.signInWithPopup(auth, provider);
      location.href = "./";   // script.js creates or loads the account there
    } catch (err) {
      if (err.code === "auth/popup-blocked") location.href = "./";
    }
  };
} catch (err) {
  console.error("Sign-in unavailable in demo:", err);
}
