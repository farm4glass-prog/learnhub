




/* =========================================================================
   FARM4GLASS — script.js
   Security patch, October 2026:
     - Every student-written field rendered as HTML now goes through esc()
       (admin Members table, advisor dashboard, profile chips, blog, partners,
       rubrics, prepared-event history).
     - Display name, chapter, and association are length-limited and reject
       < and > on save.
     - The leaderboard reads a separate "leaderboard/{uid}" collection that
       only holds name, chapter, XP, streak, lesson count, partner, and the
       hidden flag — no emails, no quiz history. Each student keeps their own
       entry in sync; Admin > Members has a button to rebuild everyone's.
   Deploy this file BEFORE publishing the matching firestore.rules.
   ========================================================================= */

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import {
  initializeAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect,
  getRedirectResult, onAuthStateChanged, signOut,
  browserLocalPersistence, browserSessionPersistence, browserPopupRedirectResolver
} from "https://www.gstatic.com/firebasejs/12.17.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc,
  collection, getDocs, orderBy, query, limit, where, serverTimestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app-check.js";
import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-ai.js";

// ========================= FIREBASE =========================
const firebaseConfig = {
  apiKey: "AIzaSyBbx0tdGbQBeUmWnTMHdipSLPrp6zo6n6c",
  authDomain: "farm4glass-142b7.firebaseapp.com",
  projectId: "farm4glass-142b7",
  storageBucket: "farm4glass-142b7.firebasestorage.app",
  messagingSenderId: "1080688954531",
  appId: "1:1080688954531:web:334be5bdfae4d338e74316",
  measurementId: "G-27SR58HRSZ"
};

const ADMIN_EMAILS = ["farm4glass@gmail.com"];

function isAdmin(user) {
  return user && ADMIN_EMAILS.includes(user.email);
}

const app = initializeApp(firebaseConfig);

// ========================= APP CHECK =========================
// App Check is required by Firebase AI Logic (used by the Prepared Event AI tab).
// Register the site under Firebase console > Security > App Check with reCAPTCHA v3
// and paste the site key below. The site key is public — safe to commit.
//
// Leaving this blank turns App Check OFF. The rest of the site works normally;
// only the Prepared Event AI tab is disabled. Registering a PLACEHOLDER key is
// worse than none at all — reCAPTCHA returns 400s and, if App Check enforcement
// is on for Firestore, every read fails as "Missing or insufficient permissions".
//
// On localhost, the debug flag prints a token in the console; register it under
// App Check > Apps > Manage debug tokens.
const RECAPTCHA_V3_SITE_KEY = "";

if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

let appCheckReady = false;
if (RECAPTCHA_V3_SITE_KEY && !RECAPTCHA_V3_SITE_KEY.startsWith("YOUR_")) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(RECAPTCHA_V3_SITE_KEY),
      isTokenAutoRefreshEnabled: true
    });
    appCheckReady = true;
  } catch (e) {
    console.error("App Check failed to initialize:", e);
  }
} else {
  console.warn(
    "App Check is off — no reCAPTCHA v3 site key set in script.js. " +
    "Everything works except Prepared Event AI, which needs it."
  );
}

const auth = initializeAuth(app, {
  persistence: [browserLocalPersistence, browserSessionPersistence],
  popupRedirectResolver: browserPopupRedirectResolver
});
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

// ========================= ICONS (inline SVG, no emoji) =========================
// Every icon is a small stroke-based SVG string. Rendered via .icon-svg wrapper.
const ICONS = {
  play: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="10,8 16,12 10,16" fill="currentColor" stroke="none"/></svg>`,
  quiz: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 9h.01M8 13h.01M8 17h.01"/><path d="M12 9h5M12 13h5M12 17h5"/></svg>`,
  book: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  users: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  clipboard: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="12" height="17" rx="2"/><rect x="9" y="2" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h6"/></svg>`,
  monitor: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>`,
  palette: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.4-.3-.4-.5-.9-.5-1.4 0-1.1.9-2 2-2h2.3A4.2 4.2 0 0 0 21 12c0-5-4-9-9-9z"/><circle cx="7.5" cy="10.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="7" r="1.1" fill="currentColor" stroke="none"/><circle cx="16" cy="10" r="1.1" fill="currentColor" stroke="none"/><circle cx="9" cy="15" r="1.1" fill="currentColor" stroke="none"/></svg>`,
  flame: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c1 3-2 4-2 7a4 4 0 0 0 8 0c0-1-.3-2-1-3 2 1 3 3 3 6a6 6 0 0 1-12 0c0-4 2-5 4-10z"/></svg>`,
  flag: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3v18"/><path d="M5 4h11l-2 4 2 4H5"/></svg>`,
  star: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12,3 14.7,9.2 21.5,9.8 16.4,14.3 17.9,21 12,17.4 6.1,21 7.6,14.3 2.5,9.8 9.3,9.2"/></svg>`,
  award: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M9 13.5 7 22l5-3 5 3-2-8.5"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v4a4 4 0 0 1-8 0V4z"/><path d="M8 4H4v2a4 4 0 0 0 4 4"/><path d="M16 4h4v2a4 4 0 0 1-4 4"/><path d="M10 15h4v3h-4z"/><path d="M8 21h8"/></svg>`,
  medal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="15" r="6"/><path d="M9 10 6 3M15 10l3-7M9 4h6"/></svg>`,
  zap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13,2 3,14 11,14 9,22 21,10 13,10" fill="currentColor" stroke="none"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>`,
  alert: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/></svg>`,
  calendar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>`,
  target: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/></svg>`,
  bulb: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.6.6 1 1.4 1 2.5h6c0-1.1.4-1.9 1-2.5A6 6 0 0 0 12 3z"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>`,
  bookmark: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4V3z"/></svg>`,
  bookmarkFilled: `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4V3z"/></svg>`,
  mail: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 6 8 7 8-7"/></svg>`,
  timer: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2h4"/><path d="M12 14 15 11"/><circle cx="12" cy="14" r="8"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m20 6-11 11-5-5"/></svg>`,
  file: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z"/><path d="M14 2v5h5"/><path d="M9 13h6M9 17h6"/></svg>`,
  download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M4 21h16"/></svg>`,
  external: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>`,
  pencil: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>`
};

function icon(name) {
  return `<span class="icon-svg">${ICONS[name] || ""}</span>`;
}

// Map course "group" to an icon (used for course cards + featured/pasture rows)
const GROUP_ICONS = {
  "cluster": "book",
  "role-play": "users",
  "prepared event": "clipboard",
  "online simulation": "monitor",
  "branding": "palette"
};
function groupIcon(group) {
  return GROUP_ICONS[group] || "book";
}

// ========================= COURSE CATEGORIES =========================
// Filter buttons on the Course Catalog, in the order they appear.
// Add a category here and it shows up as a filter — even before a course
// exists for it (students get a "coming soon" message instead of nothing).
const COURSE_CATEGORIES = [
  "Cluster Exams",
  "Principles of Business Administration Events",
  "Individual Series Events",
  "Team Decision Making Events",
  "Personal Financial Literacy Event",
  "Business Operations Research Events",
  "Project Management Events",
  "Entrepreneurship Events",
  "Integrated Marketing Campaign Events",
  "Professional Selling and Consulting Events",
  "Stock Market Game",
  "Virtual Business Challenge",
  "Branding & Design"
];

// Maps existing course IDs to a category. Kept here rather than in
// courses.json so it works whether courses load from the file or from
// Firestore. A course doc with its own "category" field wins over this map.
const COURSE_CATEGORY_BY_ID = {
  "marketing": "Cluster Exams",
  "finance": "Cluster Exams",
  "hospitality": "Cluster Exams",
  "business-admin-core": "Cluster Exams",
  "business-management": "Cluster Exams",
  "entrepreneurship-cluster": "Cluster Exams",
  "pfl-cluster": "Cluster Exams",
  "principles": "Principles of Business Administration Events",
  "individual-series": "Individual Series Events",
  "team-decision": "Team Decision Making Events",
  "pfl-event": "Personal Financial Literacy Event",
  "business-research": "Business Operations Research Events",
  "project-management": "Project Management Events",
  "entrepreneurship-events": "Entrepreneurship Events",
  "integrated-marketing": "Integrated Marketing Campaign Events",
  "virtual-business": "Virtual Business Challenge",
  "stock-market": "Stock Market Game",
  "branding-basics": "Branding & Design"
};

// Fallback for courses an admin adds later without a category.
const GROUP_CATEGORY_FALLBACK = {
  "cluster": "Cluster Exams",
  "branding": "Branding & Design",
  "online simulation": "Virtual Business Challenge"
};

function courseCategory(course) {
  if (!course) return "";
  return course.category
    || COURSE_CATEGORY_BY_ID[course.id]
    || GROUP_CATEGORY_FALLBACK[course.group]
    || "";
}

// Cluster exam courses keep their practice questions. Every other course
// swaps them for an interactive Activity worksheet. A course doc can force
// either one with  mode: "activity"  or  mode: "quiz"  (Admin > Courses has
// a button for it), which wins over the category.
function courseUsesActivities(course) {
  if (!course) return false;
  if (course.mode === "activity") return true;
  if (course.mode === "quiz") return false;
  return courseCategory(course) !== "Cluster Exams";
}

// Progress helper used by the dashboard and the catalog. In an activity
// course, any leftover (empty) practice quizzes are ignored so they can't
// block a student from finishing the course.
function activeLessons(course) {
  const skipQuiz = courseUsesActivities(course);
  return (course?.lessons || []).filter(l => !l.comingSoon && !(skipQuiz && l.type === "quiz"));
}

function courseProgress(course) {
  const active = activeLessons(course);
  const done = (userData?.completedLessons || []).filter(id => active.some(l => l.id === id)).length;
  const total = active.length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

// ========================= UNITS =========================
// A course still stores a flat "lessons" array — that's what Firestore has,
// what the admin editor writes, and what the practice exam pools from. A UNIT
// is a view over that array: the video, the article, and the practice quiz
// (or, in non-cluster courses, the activity) that all belong to the same
// topic, grouped so students see one row per unit instead of three.
//
// Lessons are matched into a unit by their ID. Both naming schemes work:
//   marketing-u1-video / marketing-u1-quiz / marketing-u1-article  -> marketing-u1
//   marketing-video-1712345 / marketing-quiz-1712345               -> marketing-1712345

function unitKeyFor(lesson) {
  const id = String(lesson?.id || "");
  let m = id.match(/^(.*)-(?:video|quiz|article|activity)$/);
  if (m) return m[1];
  m = id.match(/^(.*)-(?:video|quiz|article|activity)-(\d+)$/);
  if (m) return `${m[1]}-${m[2]}`;
  return id;
}

// "Unit 1: Business Law — Practice Quiz" -> "Unit 1: Business Law"
function stripUnitSuffix(title) {
  return String(title || "")
    .replace(/\s*[\u2014\u2013-]\s*(Practice Quiz|Quiz|Article|Reading|PDF|Activity|Worksheet)\s*$/i, "")
    .trim();
}

function buildUnits(course) {
  const map = new Map();
  const usesActivities = courseUsesActivities(course);

  (course?.lessons || []).forEach(lesson => {
    // Activity courses don't show practice quizzes at all.
    if (usesActivities && lesson.type === "quiz") return;

    const key = unitKeyFor(lesson);
    if (!map.has(key)) {
      map.set(key, { key, courseId: course.id, usesActivities, video: null, article: null, quiz: null, activity: null, lessons: [] });
    }
    const unit = map.get(key);
    unit.lessons.push(lesson);
    if (lesson.type === "quiz") unit.quiz = lesson;
    else if (lesson.type === "article") unit.article = lesson;
    else if (lesson.type === "activity") unit.activity = lesson;
    else unit.video = lesson;
  });

  const units = [...map.values()];
  units.forEach((unit, i) => {
    const source = unit.video || unit.article || unit.activity || unit.quiz;
    unit.title = stripUnitSuffix(source?.title) || `Unit ${i + 1}`;
    const numbered = unit.title.match(/^Unit\s+(\d+)/i);
    unit.number = numbered ? numbered[1] : String(i + 1);
    unit.xp = unit.lessons.reduce((sum, l) => sum + (l.xp || 0), 0);
    // A unit is "coming soon" when every part inside it is flagged. One part
    // flagged on its own just locks that tab.
    unit.comingSoon = unit.lessons.length > 0 && unit.lessons.every(l => !!l.comingSoon);
  });

  return units;
}

function findUnit(courseId, unitKey) {
  const course = courses.find(c => c.id === courseId);
  if (!course) return null;
  return buildUnits(course).find(u => u.key === unitKey) || null;
}

// Which tab a given lesson lives on inside its unit.
function tabForLesson(lesson) {
  if (!lesson) return "video";
  if (lesson.type === "quiz") return "practice";
  if (lesson.type === "article") return "article";
  if (lesson.type === "activity") return "activity";
  return "video";
}

function lessonComingSoon(lesson) {
  return !!(lesson && lesson.comingSoon);
}

// Units a student can actually work through — used by progress, the planner,
// and the practice exam pool.
function activeUnits(course) {
  return buildUnits(course).filter(u => u.lessons.length && !u.comingSoon);
}

window.unitComingSoonNotice = function() {
  f4gNotice("Coming soon", "This lesson is coming soon!");
};

function unitPartDone(lesson) {
  return !!lesson && (userData?.completedLessons || []).includes(lesson.id);
}

// ========================= UNIT LOCKING =========================
// In courses that use practice questions, a unit's video stays locked until
// the practice questions of every earlier unit have been passed (60%+), or
// are waiting on admin review. Rules of thumb:
//   - units with no practice questions (or flagged "coming soon") never block
//   - a unit someone has already started stays open, so nobody loses access
//     to work they'd done before this rule existed
//   - admins can open everything
//   - activity-mode courses aren't gated
// This is a study-flow rule in the browser, not security.
const UNIT_LOCKING = false;

function unitGateQuiz(unit) {
  const q = unit?.quiz;
  return q && !q.comingSoon && (q.questions || []).length ? q : null;
}

function unitGateSatisfied(unit) {
  const q = unitGateQuiz(unit);
  if (!q) return true;
  return unitPartDone(q) || xpPending("quiz", q.id);
}

// -> { locked: bool, blocker: the earlier unit that has to be finished first }
function unitLockInfo(course, unit) {
  const open = { locked: false, blocker: null };
  if (!UNIT_LOCKING || !course || !unit) return open;
  if (isAdmin(currentUser) || courseUsesActivities(course)) return open;
  if (unit.lessons.some(unitPartDone)) return open;

  const units = buildUnits(course);
  const idx = units.findIndex(u => u.key === unit.key);
  for (let i = 0; i < idx; i++) {
    if (units[i].comingSoon) continue;
    if (!unitGateSatisfied(units[i])) return { locked: true, blocker: units[i] };
  }
  return open;
}

window.unitLockedNotice = function(courseId, unitKey) {
  const course = courses.find(c => c.id === courseId);
  const unit = findUnit(courseId, unitKey);
  const lock = unitLockInfo(course, unit);
  if (!lock.locked) return;
  f4gNotice("Locked", `Pass the practice questions in ${esc(lock.blocker.title)} to unlock this unit.`);
};

// After a practice quiz: say whether the next unit just opened.
function unitGateNotice(course, lesson, passed, completedBefore) {
  if (completedBefore || !UNIT_LOCKING || isAdmin(currentUser) || courseUsesActivities(course)) return;
  const units = buildUnits(course);
  const i = units.findIndex(u => u.quiz && u.quiz.id === lesson.id);
  const next = i >= 0 ? units.slice(i + 1).find(u => !u.comingSoon) : null;
  if (!next) return;
  if (unitGateSatisfied(units[i])) {
    f4gNotice("Next unit unlocked", `${esc(next.title)} is open.`);
  } else if (!passed) {
    f4gNotice("Almost", `Score 60% or higher on these practice questions to unlock ${esc(next.title)}.`);
  }
}

// ========================= FARM ANIMALS =========================
const ANIMALS = [
  { name: "Chick",    tagline: "Just hatched! Every champion starts somewhere.",           xpNeeded: 100,  level: 1 },
  { name: "Duckling",        tagline: "Finding your footing and building confidence.",                  xpNeeded: 250,  level: 2 },
  { name: "Sheep",         tagline: "Growing steadily through consistent practice.",              xpNeeded: 500,  level: 3 },
  { name: "Pig",         tagline: "Climbing the competition mountain!",  xpNeeded: 900,  level: 4 },
  { name: "Bee",          tagline: "Busy bee grinding in DECA!",          xpNeeded: 1500, level: 5 },
  { name: "Cow",         tagline: "Mooo-ving up in the DECA world!",      xpNeeded: 2500, level: 6 },
  { name: "Goat",     tagline: "The farm's greatest of all time!",         xpNeeded: Infinity, level: 7 }
];

function getAnimalForXP(xp) {
  let current = ANIMALS[0];
  let idx = 0;
  for (let i = 0; i < ANIMALS.length - 1; i++) {
    if (xp >= ANIMALS[i].xpNeeded) { current = ANIMALS[i + 1]; idx = i + 1; }
  }
  return { ...current, index: idx };
}

// ========================= BADGES =========================
const BADGES = [
  { id: "first-hay-bale", name: "First Hay Bale",   desc: "Complete your first lesson",           icon: "flag",   check: (u) => u.completedLessons?.length >= 1 },
  { id: "barn-burner",    name: "Barn Burner",      desc: "Reach a 3-day streak",                 icon: "flame",  check: (u) => u.streak >= 3 },
  { id: "monthly-moo",    name: "Monthly Moo",      desc: "Earn 500 XP",                          icon: "star",   check: (u) => u.xp >= 500 },
  { id: "top-rooster",    name: "Top Rooster",      desc: "Complete 10 lessons",                  icon: "award",  check: (u) => u.completedLessons?.length >= 10 },
  { id: "harvest-hero",   name: "Harvest Hero",     desc: "Finish an entire course",               icon: "trophy", check: (u, courses) => checkCourseComplete(u, courses) },
  { id: "field-hand",     name: "Field Hand",       desc: "Complete your first quiz",             icon: "quiz",   check: (u) => u.completedQuizzes >= 1 },
  { id: "ranch-legend",   name: "Ranch Legend",     desc: "Earn 1000 XP",                         icon: "medal",  check: (u) => u.xp >= 1000 },
  { id: "top-of-pasture", name: "Top of the Pasture", desc: "Reach a 7-day streak",                icon: "zap",    check: (u) => u.streak >= 7 },
];

function checkCourseComplete(userData, courses) {
  if (!courses || !userData.completedLessons) return false;

  return courses.some(course => {
    const active = activeLessons(course);
    return active.length > 0 && active.every(l => userData.completedLessons.includes(l.id));
  });
}

// ========================= DECA ASSOCIATIONS (High School) =========================
const DECA_ASSOCIATIONS = [
  "Alabama DECA", "Alaska DECA", "Arizona DECA", "Arkansas DECA", "California DECA",
  "Colorado DECA", "Connecticut DECA", "Delaware DECA", "District of Columbia DECA",
  "Florida DECA", "Georgia DECA", "Guam DECA", "Hawaii DECA", "Idaho DECA",
  "Illinois DECA", "Indiana DECA", "Iowa DECA", "Kansas DECA", "Kentucky DECA",
  "Louisiana DECA", "Maine DECA", "Maryland DECA", "Massachusetts DECA", "Michigan DECA",
  "Minnesota DECA", "Mississippi DECA", "Missouri DECA", "Montana DECA", "Nebraska DECA",
  "Nevada DECA", "New Hampshire DECA", "New Jersey DECA", "New Mexico DECA", "New York DECA",
  "North Carolina DECA", "North Dakota DECA", "Ohio DECA", "Oklahoma DECA", "Oregon DECA",
  "Pennsylvania DECA", "Puerto Rico DECA", "Rhode Island DECA", "South Carolina DECA",
  "South Dakota DECA", "Tennessee DECA", "Texas DECA", "Utah DECA", "Vermont DECA",
  "Virgin Islands DECA", "Virginia DECA", "Washington DECA", "West Virginia DECA",
  "Wisconsin DECA", "Wyoming DECA", "DECA Germany"
];

// ========================= DECA COMPETITIVE EVENTS =========================
// Used by the dropdowns on the Profile page. Grouped so the <select> can show
// optgroups. DECA revises its event list most years — when that happens, edit
// these three constants and nothing else needs to change.

const DECA_ROLEPLAY_EVENTS = {
  "Principles of Business Administration": [
    "Principles of Business Management and Administration (PBM)",
    "Principles of Entrepreneurship (PEN)",
    "Principles of Finance (PFN)",
    "Principles of Hospitality and Tourism (PHT)",
    "Principles of Marketing (PMK)"
  ],
  "Individual Series": [
    "Accounting Applications Series (ACT)",
    "Apparel and Accessories Marketing Series (AAM)",
    "Automotive Services Marketing Series (ASM)",
    "Business Finance Series (BFS)",
    "Business Services Marketing Series (BSM)",
    "Entrepreneurship Series (ENT)",
    "Food Marketing Series (FMS)",
    "Hotel and Lodging Management Series (HLM)",
    "Human Resources Management Series (HRM)",
    "Marketing Communications Series (MCS)",
    "Quick Serve Restaurant Management Series (QSRM)",
    "Restaurant and Food Service Management Series (RFSM)",
    "Retail Merchandising Series (RMS)",
    "Sports and Entertainment Marketing Series (SEM)"
  ],
  "Team Decision Making": [
    "Business Law and Ethics (BLTDM)",
    "Buying and Merchandising (BTDM)",
    "Entrepreneurship (ETDM)",
    "Financial Services (FTDM)",
    "Hospitality Services (HTDM)",
    "Marketing Management (MTDM)",
    "Sports and Entertainment Marketing (STDM)",
    "Travel and Tourism (TTDM)"
  ],
  "Personal Financial Literacy": [
    "Personal Financial Literacy (PFL)"
  ],
  "Professional Selling and Consulting": [
    "Financial Consulting (FCE)",
    "Hospitality and Tourism Professional Selling (HTPS)",
    "Professional Selling (PSE)"
  ]
};

const DECA_WRITTEN_EVENTS = {
  "Business Operations Research": [
    "Business Services Operations Research (BOR)",
    "Buying and Merchandising Operations Research (BMOR)",
    "Finance Operations Research (FOR)",
    "Hospitality and Tourism Operations Research (HTOR)",
    "Sports and Entertainment Marketing Operations Research (SEOR)"
  ],
  "Entrepreneurship": [
    "Business Growth Plan (EBG)",
    "Franchise Business Plan (EFB)",
    "Independent Business Plan (EIB)",
    "Innovation Plan (EIP)",
    "International Business Plan (IBP)",
    "Start-Up Business Plan (ESB)"
  ],
  "Integrated Marketing Campaign": [
    "Integrated Marketing Campaign — Event (IMCE)",
    "Integrated Marketing Campaign — Product (IMCP)",
    "Integrated Marketing Campaign — Service (IMCS)"
  ],
  "Project Management": [
    "Business Solutions Project (PMBS)",
    "Career Development Project (PMCD)",
    "Community Awareness Project (PMCA)",
    "Community Giving Project (PMCG)",
    "Financial Literacy Project (PMFL)",
    "Sales Project (PMSP)"
  ]
};

const DECA_CLUSTER_EXAMS = [
  "Business Administration Core",
  "Business Management and Administration",
  "Entrepreneurship",
  "Finance",
  "Hospitality and Tourism",
  "Marketing",
  "Personal Financial Literacy"
];

// Builds <option> markup, with <optgroup> when the source is grouped.
function eventOptionsHtml(source, selectedValue, placeholder) {
  const opt = v =>
    `<option value="${v.replace(/"/g, "&quot;")}" ${v === selectedValue ? "selected" : ""}>${v}</option>`;

  const head = `<option value="" ${!selectedValue ? "selected" : ""}>${placeholder}</option>`;

  if (Array.isArray(source)) return head + source.map(opt).join("");

  return head + Object.entries(source).map(([group, items]) =>
    `<optgroup label="${group}">${items.map(opt).join("")}</optgroup>`
  ).join("");
}

// ========================= KPI FALLBACK SET =========================
// The full Marketing Career Cluster PI list lives in kpis.json. This small
// hand-written set is only used if that file can't be loaded at all.
const KPI_SEED = [
  {
    id: "channels-of-distribution",
    title: "Explain the concept of channels of distribution",
    cluster: "Marketing",
    explanation: "A channel of distribution is the path a product takes from producer to final consumer, and it can involve any number of intermediaries such as wholesalers, agents, and retailers, or it can be direct with no intermediaries at all.",
    example: "A clothing brand sells directly to consumers through its own website (a direct/zero-level channel) while also selling through department stores (an indirect channel with a retailer as the intermediary).",
    judgeExpectations: "Judges want to hear that you understand who is involved in getting the product from the business to the customer, and that you can explain why a business would choose a particular channel (cost, control, reach, speed).",
    commonMistakes: "Competitors often confuse 'channels of distribution' with 'physical distribution' (the actual transportation/logistics) or forget to mention that a channel can be direct with zero intermediaries.",
    sampleAnswer: "\"Our business uses an indirect channel of distribution — we manufacture the product, sell it to a regional wholesaler, who then sells it to local retailers, who sell it to the final customer. We chose this channel because it lets us reach more customers than we could on our own, even though it means we give up some control over how the product is presented at retail.\""
  },
  {
    id: "business-ethics",
    title: "Describe the nature of business ethics",
    cluster: "Business Management + Administration",
    explanation: "Business ethics refers to the moral principles and standards that guide behavior in the business world, covering how a company treats employees, customers, competitors, and the community, beyond what the law strictly requires.",
    example: "A company voluntarily recalls a product at significant cost after discovering a minor safety defect, even though it wasn't legally required to, because leadership decided customer safety came first.",
    judgeExpectations: "Judges look for the ability to distinguish ethical behavior from merely legal behavior, and to explain why ethical conduct matters for long-term reputation and trust, not just short-term profit.",
    commonMistakes: "A common mistake is only talking about what's illegal instead of what's unethical — ethics is broader than the law. Competitors also sometimes give a vague answer without a concrete example.",
    sampleAnswer: "\"In this situation, I'd want to make sure our decision reflects strong business ethics — even though nothing here breaks the law, being transparent with the customer about the mistake builds trust and protects our reputation long-term, which matters more than the short-term cost.\""
  },
  {
    id: "marketing-information-management",
    title: "Explain the concept of marketing-information management",
    cluster: "Marketing",
    explanation: "Marketing-information management is the ongoing process of gathering, analyzing, and using data about customers, competitors, and the market to make better business decisions.",
    example: "A coffee shop tracks which drinks sell best by time of day using its point-of-sale data, then adjusts staffing and promotions around those patterns.",
    judgeExpectations: "Judges want you to connect data collection to a specific decision — not just 'the business collects data,' but how that data changes what the business actually does.",
    commonMistakes: "Competitors often describe collecting data (surveys, sales reports) but never explain what decision that data informed, which misses the 'management' part of the concept.",
    sampleAnswer: "\"We'd use marketing-information management by tracking customer purchase data and running short surveys after checkout. If the data shows a certain product consistently underperforms in a specific region, we can adjust our regional marketing mix instead of guessing.\""
  },
  {
    id: "technology-in-selling",
    title: "Describe the use of technology in the selling function",
    cluster: "Marketing",
    explanation: "Technology in selling covers tools like customer relationship management (CRM) software, digital presentations, and mobile point-of-sale systems that help salespeople manage relationships and close sales more efficiently.",
    example: "A sales rep uses a CRM to track every past conversation with a client, so they can follow up with personalized details instead of starting from scratch each time.",
    judgeExpectations: "Judges expect a specific technology and a clear benefit — efficiency, personalization, or better customer tracking — rather than just saying 'businesses use technology to sell more.'",
    commonMistakes: "Vague answers like 'they use computers' without naming a real tool or explaining the benefit are the most common mistake here.",
    sampleAnswer: "\"I'd recommend using a CRM system so our sales team can log every customer interaction. That way, when a customer calls back, whoever answers can see their order history immediately and offer more relevant recommendations, which builds trust and speeds up the sale.\""
  },
  {
    id: "concept-of-insurance",
    title: "Explain the concept of insurance",
    cluster: "Finance / Personal Financial Literacy",
    explanation: "Insurance is a risk-management tool where a person or business pays a premium to an insurer in exchange for financial protection against a specified loss, spreading risk across many policyholders.",
    example: "A homeowner pays a monthly premium so that if their house is damaged in a fire, the insurance company covers the repair costs instead of the homeowner paying entirely out of pocket.",
    judgeExpectations: "Judges want you to explain the risk-transfer idea (premium now in exchange for protection against a larger potential loss later), not just 'insurance protects you.'",
    commonMistakes: "Competitors often skip explaining premiums entirely or confuse insurance with savings, missing that insurance is about pooling and transferring risk.",
    sampleAnswer: "\"Insurance lets us transfer the financial risk of something bad happening — like a fire or an accident — to an insurance company. We pay a smaller, predictable premium regularly, so that if something rare but expensive happens, we're not stuck paying the full cost ourselves.\""
  },
  {
    id: "managerial-accounting",
    title: "Discuss the nature of managerial accounting",
    cluster: "Finance",
    explanation: "Managerial accounting is the process of preparing financial reports and data for internal use — helping managers plan, control costs, and make operational decisions — as opposed to financial accounting, which is for external stakeholders.",
    example: "A factory manager uses a cost report showing the cost per unit produced to decide whether to keep running an older machine or invest in a newer, more efficient one.",
    judgeExpectations: "Judges want you to contrast managerial accounting (internal, decision-focused) with financial accounting (external, compliance-focused), and tie it to an actual internal decision.",
    commonMistakes: "A common mistake is describing financial statements meant for investors (like an annual report) instead of internal reports meant for managers.",
    sampleAnswer: "\"As the manager, I'd use managerial accounting reports — specifically a cost-per-unit breakdown — to decide whether raising prices or cutting costs makes more sense. This is different from our financial statements, which are for our external investors and lenders.\""
  },
  {
    id: "effective-communications",
    title: "Explain the nature of effective communications",
    cluster: "Communications / Business Administration Core",
    explanation: "Effective communication means a message is clearly understood as intended by the sender, which requires clarity, the right channel, active listening, and feedback to confirm understanding.",
    example: "A manager giving instructions confirms understanding by asking the employee to repeat back the key steps, catching a misunderstanding before it causes an error.",
    judgeExpectations: "Judges want you to mention two-way communication (feedback/confirmation), not just 'saying things clearly.' Bonus points for naming barriers to communication and how to overcome them.",
    commonMistakes: "Competitors often define communication as one-directional (just sending a message) and forget that effective communication requires confirming the receiver understood correctly.",
    sampleAnswer: "\"To make sure this instruction is communicated effectively, I'd explain it clearly, choose an appropriate channel — maybe a quick meeting instead of just an email for something urgent — and then ask the team to summarize back what they heard, so I can catch any misunderstanding immediately.\""
  },
  {
    id: "need-for-financial-information",
    title: "Describe the need for financial information",
    cluster: "Finance",
    explanation: "Businesses and individuals need financial information to track performance, make informed decisions, satisfy legal/tax requirements, and communicate financial health to stakeholders like investors, lenders, and owners.",
    example: "A small business owner reviews monthly income statements to catch a decline in profit margin early, before it becomes a bigger cash-flow problem.",
    judgeExpectations: "Judges want multiple reasons (decision-making, compliance, communicating to stakeholders) rather than just one, and ideally a specific example of a decision that financial information supports.",
    commonMistakes: "Competitors often only mention 'to pay taxes' and miss the broader decision-making and stakeholder-communication purposes.",
    sampleAnswer: "\"We need financial information for a few reasons: to track whether we're actually profitable, to meet legal reporting and tax requirements, and to show lenders or investors that we're a sound business worth funding or continuing to support.\""
  },
  {
    id: "customer-relationship-management",
    title: "Explain the concept of customer relationship management",
    cluster: "Marketing",
    explanation: "Customer relationship management (CRM) is the ongoing process businesses use to build and maintain positive, long-term relationships with customers in order to increase loyalty and repeat business.",
    example: "A retailer's loyalty program tracks purchase history and sends personalized discount offers on items a customer buys often, encouraging repeat visits.",
    judgeExpectations: "Judges want the connection between CRM activities and the goal of customer loyalty/retention — not just 'being nice to customers.'",
    commonMistakes: "A common mistake is describing customer service (handling a single complaint) instead of the longer-term relationship-building strategy CRM actually describes.",
    sampleAnswer: "\"I'd build our customer relationship management around a loyalty program that tracks what each customer buys, so we can send them personalized offers. This keeps customers coming back because they feel like the business understands their preferences, not just treated as a one-time sale.\""
  },
  {
    id: "positioning-products-services",
    title: "Describe factors used by businesses to position products/services",
    cluster: "Marketing",
    explanation: "Positioning is how a business shapes the way a product is perceived relative to competitors, using factors like price, quality, features, target market, and brand image to carve out a distinct place in the customer's mind.",
    example: "A coffee brand positions itself as the 'premium, ethically-sourced' option, charging a higher price and emphasizing sourcing transparency, rather than competing purely on low price.",
    judgeExpectations: "Judges want at least two or three specific positioning factors (not just 'price') and ideally a clear example of how those factors differentiate the business from competitors.",
    commonMistakes: "Competitors often name only price or only quality and don't explain how that factor differentiates the business from a specific type of competitor.",
    sampleAnswer: "\"We'd position our product around quality and brand image rather than price — emphasizing premium ingredients and ethical sourcing lets us stand apart from lower-cost competitors and justify a higher price point to the customers who value that.\""
  }
];

// ========================= GLOBALS =========================
let currentUser = null;
let userData = null;
let courses = [];
let coursesLoaded = false;
let currentCourseId = null;
let currentLesson = null;
let currentUnitKey = null;
let currentUnitTab = "video";
let quizState = {};
let lbMode = "xp";
let lbPage = 0;
let lbUsers = [];
let adminSelectedCourseId = null;
let adminActiveSubTab = "courses";
let kpis = [];
let kpisLoaded = false;
let selectedKPIId = null;
let kpiActiveCategory = "Marketing";
let calendarEvents = [];
let calendarEventsLoaded = false;
let adminEditingEventId = null;
let blogs = [];
let blogsLoaded = false;
let adminEditingBlogId = null;
let examState = null;
let examTimerInterval = null;
let partners = [];
let partnersLoaded = false;
let adminEditingPartnerId = null;
let activityState = null;
let adminMembersCache = new Map();

// ========================= PROFILE TEXT LIMITS =========================
// Enforced here on save AND in firestore.rules, so a student can't get around
// them from the browser console.
const MAX_DISPLAY_NAME = 60;
const MAX_CHAPTER = 80;
const MAX_ASSOCIATION = 80;
const ANGLE_BRACKETS = /[<>]/;

function cleanProfileText(s, max) {
  return String(s || "").replace(/[<>]/g, "").trim().slice(0, max);
}

// ========================= LEADERBOARD PROJECTION =========================
// Rankings read "leaderboard/{uid}" instead of the full user documents, so a
// student opening devtools can't pull classmates' emails, quiz scores, or
// exam history. Every field here mirrors the user doc exactly — the Firestore
// rules check that, so a student can't post a fake XP total here either.
function leaderboardEntryFor(u, uid) {
  return {
    uid,
    displayName: u.displayName ?? "",
    chapter: u.chapter ?? "",
    xp: u.xp ?? 0,
    streak: u.streak ?? 0,
    lessons: (u.completedLessons || []).length,
    partnerId: u.partnerId ?? "",
    hidden: !!u.hiddenFromLeaderboard
  };
}

async function syncLeaderboard() {
  if (!currentUser || !userData) return;
  try {
    await setDoc(doc(db, "leaderboard", currentUser.uid), leaderboardEntryFor(userData, currentUser.uid));
  } catch (e) {
    console.error("Couldn't update your leaderboard entry:", e);
  }
}

// ========================================================================
// ========================= XP GUARD =====================================
// ========================================================================
// Every way of earning XP goes through awardXP(). It measures how long the
// student actually spent, checks the award for signs of farming, and either
// counts it right away or parks it in the "xpReviews" collection until an
// admin approves it under Admin > Review. Change the numbers below to make
// it stricter or looser — nothing else needs to change.
const XPG = {
  MIN_WATCH_FRACTION: 0.15,    // video / article: at least this share of its listed duration
  MIN_WATCH_FLOOR_SEC: 20,     // ...and never less than this many seconds
  MIN_SEC_PER_QUESTION: 2,     // practice questions and practice exams
  MIN_SEC_PER_FIELD: 6,        // activity worksheets, per answerable field
  BURST_COUNT: 5,              // this many XP awards...
  BURST_WINDOW_SEC: 60,        // ...inside this many seconds counts as a burst
  DAILY_REVIEW_THRESHOLD: 600, // XP in one (UTC) day before further XP is held
  SINGLE_AWARD_MAX: 100,       // a single award above this is always held (matches the Firestore rule)
  HOLD_ALL_AT: 3,              // with this many reviews pending, every new award is held too
  MAX_PENDING: 8               // no new reviews are created past this, so the queue can't be flooded
};

function xpgRandomId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function xpgFmt(sec) {
  sec = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m) return `${m}m ${String(s).padStart(2, "0")}s`;
  return `${s}s`;
}

function durationMinutes(text) {
  const m = String(text || "").match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : 0;
}

function findLessonById(id) {
  for (const course of courses) {
    const lesson = (course.lessons || []).find(l => l.id === id);
    if (lesson) return { lesson, course };
  }
  return null;
}

/* ---------- time on task ----------
   Counts seconds a lesson (video, article, activity, practice questions) was
   open AND the browser tab was visible. It can't tell whether a video is
   playing or paused, so treat it as "time spent on the page", not proof of
   watching. Totals are also kept in localStorage so a refresh mid-video
   doesn't throw the time away. */
const timeTracker = { entries: {}, active: null };

function ttStoreKey() { return `f4g-time-${currentUser?.uid || "anon"}`; }
function ttRead() {
  try { return JSON.parse(localStorage.getItem(ttStoreKey()) || "{}"); } catch (e) { return {}; }
}
function ttWrite(map) {
  try {
    const keys = Object.keys(map);
    if (keys.length > 200) keys.slice(0, keys.length - 200).forEach(k => delete map[k]);
    localStorage.setItem(ttStoreKey(), JSON.stringify(map));
  } catch (e) { /* storage off — time just won't survive a refresh */ }
}

function trackerSuspend() {
  const key = timeTracker.active;
  const e = timeTracker.entries[key];
  if (!e || !e.since) return;
  e.ms += Date.now() - e.since;
  e.since = null;
  const map = ttRead();
  map[key] = Math.round(e.ms / 1000);
  ttWrite(map);
}
function trackerStop() {
  trackerSuspend();
  timeTracker.active = null;
}
function trackerStart(key) {
  trackerStop();
  if (!key) return;
  const e = timeTracker.entries[key] || (timeTracker.entries[key] = { ms: (ttRead()[key] || 0) * 1000, since: null });
  timeTracker.active = key;
  if (document.visibilityState === "visible") e.since = Date.now();
}
function trackerReset(key) {
  if (timeTracker.active === key) timeTracker.active = null;
  delete timeTracker.entries[key];
  const map = ttRead();
  delete map[key];
  ttWrite(map);
}
function trackerSeconds(key) {
  const e = timeTracker.entries[key];
  if (!e) return Math.round(ttRead()[key] || 0);
  return Math.round((e.ms + (e.since ? Date.now() - e.since : 0)) / 1000);
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    trackerSuspend();
  } else {
    const e = timeTracker.entries[timeTracker.active];
    if (e && !e.since) e.since = Date.now();
  }
});

/* ---------- held awards (this student's side) ---------- */
let myReviews = [];
const xpgInFlight = new Set();

function xpPending(type, lessonId) {
  return myReviews.some(r => r.status === "pending" && r.type === type && r.lessonId === lessonId);
}
function xpPendingLesson(lessonId) {
  return myReviews.some(r => r.status === "pending" && r.lessonId === lessonId);
}
function xpPendingCount() {
  return myReviews.filter(r => r.status === "pending").length;
}

async function loadMyReviews() {
  if (!currentUser) return;
  try {
    const snap = await getDocs(query(collection(db, "xpReviews"), where("uid", "==", currentUser.uid)));
    myReviews = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    xpAnnounceDecisions();
  } catch (e) {
    console.error("Couldn't load your held awards — check the Firestore rule for \"xpReviews\":", e);
  }
}

// Tells the student once when an admin has decided on something they had held.
function xpAnnounceDecisions() {
  if (!currentUser) return;
  const key = `f4g-reviews-seen-${currentUser.uid}`;
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem(key) || "[]"); } catch (e) { seen = []; }

  const fresh = myReviews.filter(r => r.status !== "pending" && !seen.includes(r.id));
  if (!fresh.length) return;

  const approved = fresh.filter(r => r.status === "approved");
  const rejected = fresh.filter(r => r.status === "rejected");
  const xp = approved.reduce((sum, r) => sum + (Number(r.xp) || 0), 0);
  const parts = [];
  if (approved.length) parts.push(`${approved.length} approved (+${xp} XP)`);
  if (rejected.length) parts.push(`${rejected.length} not approved`);

  setTimeout(() => f4gNotice("Review update", `Your held awards: ${parts.join(", ")}.`), 1200);
  try { localStorage.setItem(key, JSON.stringify([...seen, ...fresh.map(r => r.id)].slice(-200))); } catch (e) { /* ignore */ }
}

/* ---------- the checks ---------- */
function xpgEvaluate({ xp, durationSec, minSec }) {
  const flags = [];
  const now = Date.now();
  const log = userData.activityLog || [];
  const today = new Date().toISOString().slice(0, 10);

  if (xp > XPG.SINGLE_AWARD_MAX) {
    flags.push(`One award of ${xp} XP is above the ${XPG.SINGLE_AWARD_MAX} XP single-award limit`);
  }
  if (minSec > 0 && durationSec < minSec) {
    flags.push(`Only ${xpgFmt(durationSec)} spent on it; at least ${xpgFmt(minSec)} expected`);
  }
  const recent = log.filter(e => (e.xp || 0) > 0 && e.at && now - Date.parse(e.at) < XPG.BURST_WINDOW_SEC * 1000).length;
  if (recent >= XPG.BURST_COUNT) {
    flags.push(`${recent} XP awards in the last ${XPG.BURST_WINDOW_SEC} seconds`);
  }
  const todayXp = log.filter(e => e.date === today).reduce((sum, e) => sum + (e.xp || 0), 0);
  if (todayXp + xp > XPG.DAILY_REVIEW_THRESHOLD) {
    flags.push(`Would bring today's XP to ${todayXp + xp} (review threshold ${XPG.DAILY_REVIEW_THRESHOLD})`);
  }
  return flags;
}

// The single door for XP. Returns { status } where status is one of:
//   "counted"  XP (and any lesson completion) was applied
//   "held"     sent to the admin review queue, nothing applied yet
//   "pending"  this exact item is already waiting in the queue
//   "blocked"  too many reviews already pending
//   "none" / "busy" / "error"
async function awardXP(a) {
  const xp = Math.max(0, Math.round(Number(a.xp) || 0));
  const flightKey = `${a.type}:${a.lessonId}`;
  if (!currentUser || !userData) return { status: "error" };
  if (xpgInFlight.has(flightKey)) return { status: "busy" };
  xpgInFlight.add(flightKey);

  try {
    const userRef = doc(db, "users", currentUser.uid);

    // Start from what is really stored, so an admin approval that landed while
    // this tab was open is never overwritten by stale numbers.
    const stored = (await getDoc(userRef)).data();
    if (stored) Object.assign(userData, stored);

    const completeId = a.completeLessonId || null;
    const needsCompletion = !!completeId && !(userData.completedLessons || []).includes(completeId);
    if (xp === 0 && !needsCompletion) return { status: "none" };

    const ctx = {
      xp,
      type: a.type,
      lessonId: a.lessonId,
      title: a.title || "",
      detail: a.detail || "",
      durationSec: Math.max(0, Math.round(a.durationSec || 0)),
      minSec: Math.max(0, Math.round(a.minSec || 0)),
      score: a.score == null ? null : a.score,
      completeLessonId: completeId
    };

    const flags = xp > 0 ? xpgEvaluate(ctx) : [];
    if (xp > 0 && !flags.length && xpPendingCount() >= XPG.HOLD_ALL_AT) {
      flags.push(`${xpPendingCount()} earlier awards are still waiting on review`);
    }

    return flags.length ? await xpgHold(ctx, flags) : await xpgApply(ctx, userRef, needsCompletion);
  } finally {
    xpgInFlight.delete(flightKey);
  }
}

async function xpgApply(ctx, userRef, needsCompletion) {
  const nowIso = new Date().toISOString();
  const entry = { date: nowIso.slice(0, 10), at: nowIso, xp: ctx.xp, lessonId: ctx.lessonId, type: ctx.type, durationSec: ctx.durationSec };
  if (ctx.score != null) entry.score = ctx.score;

  const activityLog = [...(userData.activityLog || []), entry].slice(-300);
  const updates = { activityLog };
  if (ctx.xp > 0) {
    updates.xp = (userData.xp || 0) + ctx.xp;
    updates.lastXpAt = serverTimestamp();
  }
  if (needsCompletion) updates.completedLessons = [...(userData.completedLessons || []), ctx.completeLessonId];

  const oldAnimal = getAnimalForXP(userData.xp || 0);
  await updateDoc(userRef, updates);

  userData.activityLog = activityLog;
  if (ctx.xp > 0) userData.xp = updates.xp;
  if (needsCompletion) userData.completedLessons = updates.completedLessons;
  syncLeaderboard();

  if (ctx.xp > 0) {
    showXPToast(ctx.xp);
    const newAnimal = getAnimalForXP(userData.xp);
    if (newAnimal.index > oldAnimal.index) setTimeout(() => showLevelUpModal(newAnimal), 800);
  }
  await checkAndAwardBadges();
  return { status: "counted", xp: ctx.xp };
}

async function xpgHold(ctx, flags) {
  if (xpPending(ctx.type, ctx.lessonId)) {
    f4gNotice("Already waiting on review", "This one is already in the review queue — you don't need to do it again.");
    return { status: "pending" };
  }
  if (xpPendingCount() >= XPG.MAX_PENDING) {
    f4gNotice("Too many awards waiting", "Several of your awards are still waiting on review. New XP counts again once an admin clears them.");
    return { status: "blocked" };
  }

  const id = xpgRandomId("rev");
  const review = {
    id,
    uid: currentUser.uid,
    displayName: userData.displayName || "",
    email: currentUser.email || "",
    chapter: userData.chapter || "",
    type: ctx.type,
    lessonId: ctx.lessonId,
    title: ctx.title,
    detail: ctx.detail,
    xp: ctx.xp,
    score: ctx.score,
    durationSec: ctx.durationSec,
    minSec: ctx.minSec,
    flags,
    payload: { completeLessonId: ctx.completeLessonId },
    status: "pending",
    createdAt: new Date().toISOString()
  };

  await setDoc(doc(db, "xpReviews", id), review);
  myReviews.push(review);
  // The reasons stay with the admin — students just hear it's being checked.
  f4gNotice("Held for review", `${esc(ctx.title || "This activity")}: +${ctx.xp} XP will be added once an admin approves it.`);
  return { status: "held", flags };
}

function xpgOutcomeText(award, xp) {
  if (award.status === "held") return `+${xp} XP held for admin review`;
  if (award.status === "pending") return "XP for this is already waiting on admin review";
  if (award.status === "blocked") return "Too many awards are waiting on review — XP not added";
  return "";
}

// ========================= LOGIN =========================
async function loginWithGoogle() {
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    console.error("Popup sign-in failed, falling back to redirect:", e);
    if (/popup|cancelled|closed|blocked|Database/i.test(e.message || "")) {
      await signInWithRedirect(auth, provider);
    } else {
      alert(e.message);
    }
  }
}

getRedirectResult(auth).catch(e => console.error("Redirect sign-in failed:", e));

document.getElementById("landingLogin")?.addEventListener("click", loginWithGoogle);
document.getElementById("heroLogin")?.addEventListener("click", loginWithGoogle);
document.getElementById("aboutLogin")?.addEventListener("click", loginWithGoogle);

// Bound once here, not inside renderSidebar(). renderSidebar runs on every XP
// change, and re-binding there stacked up a new listener each time — one click
// then fired signOut several times over.
document.getElementById("logoutBtn")?.addEventListener("click", async () => {
  // Save any activity answers still waiting on the autosave timer first.
  await activityFlush();
  signOut(auth);
});

// ========================= AUTH STATE =========================
onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;

    document.getElementById("nav-admin")?.classList.toggle("hidden", !isAdmin(user));

    document.getElementById("landingPage")?.classList.add("hidden");
    document.getElementById("portal")?.classList.remove("hidden");

    // Everything that reads Firestore starts here, not at page load.
    startDataLoads();

    try {
      const userRef = doc(db, "users", user.uid);
      const userSnap = await getDoc(userRef);

      if (!userSnap.exists()) {
        await setDoc(userRef, {
          displayName: cleanProfileText(user.displayName, MAX_DISPLAY_NAME) || "DECA Student",
          email: user.email,
          photoURL: user.photoURL || "",
          chapter: "",
          association: "",
          xp: 0,
          streak: 0,
          bestStreak: 0,
          lastActiveDate: "",
          completedLessons: [],
          completedQuizzes: 0,
          earnedBadges: [],
          quizScores: {},
          bookmarkedLessons: [],
          bookmarkedKPIs: [],
          examAttempts: [],
          preparedEventReviews: []
        });
      }

      const fresh = await getDoc(userRef);
      userData = fresh.data();
      // Fill in defaults locally for accounts created before these fields existed
      userData.association = userData.association || "";
      userData.bookmarkedLessons = userData.bookmarkedLessons || [];
      userData.bookmarkedKPIs = userData.bookmarkedKPIs || [];
      userData.examAttempts = userData.examAttempts || [];
      userData.preparedEventReviews = userData.preparedEventReviews || [];
      loadMyReviews();
      if (isAdmin(currentUser)) adminRefreshPendingCount();

      await updateStreak(userRef);
      // Re-read so the leaderboard entry mirrors exactly what's stored.
      const synced = await getDoc(userRef);
      Object.assign(userData, synced.data());
      syncLeaderboard();
      renderAll();
    } catch (e) {
      console.error("Failed to load user data:", e);
      showLoadError(
        "We couldn't load your profile data. This is usually a Firestore permissions issue — check the browser console for the exact error, and double-check your Firestore Security Rules allow this user to read/write their own document."
      );
    }
  } else {
    currentUser = null;
    userData = null;
    activityState = null;
    if (examTimerInterval) { clearInterval(examTimerInterval); examTimerInterval = null; }
    document.getElementById("portal")?.classList.add("hidden");
    document.getElementById("landingPage")?.classList.remove("hidden");
  }
});

// ========================= ERROR DISPLAY =========================
function showLoadError(message) {
  const grid = document.getElementById("courseGrid");
  if (grid) {
    grid.innerHTML = `<div class="lb-loading">${icon("alert")} ${message}</div>`;
  }
  const dash = document.getElementById("featuredCourses");
  if (dash) {
    dash.innerHTML = `<div class="lb-loading">${icon("alert")} ${message}</div>`;
  }
}

// ========================= STREAK =========================
async function updateStreak(userRef) {
  const today = new Date().toISOString().slice(0, 10);
  const last = userData.lastActiveDate || "";
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  let newStreak = userData.streak || 0;
  if (last === today) return; // already counted today

  if (last === yesterday) {
    newStreak += 1;
  } else if (last !== today) {
    newStreak = 1;
  }

  const bestStreak = Math.max(newStreak, userData.bestStreak || 0);
  await updateDoc(userRef, { streak: newStreak, bestStreak, lastActiveDate: today });
  userData.streak = newStreak;
  userData.bestStreak = bestStreak;
  userData.lastActiveDate = today;

  if ([3, 7, 14, 30, 50, 100].includes(newStreak)) {
    setTimeout(() => {
      f4gNotice(`${newStreak} day streak`, "That consistency is the whole game. Keep going.");
      f4gBurst(120, window.innerHeight - 90, 22, 150);
    }, 900);
  }
}

// ========================= DATA LOADS =========================
// These all read Firestore, and Firestore rules require a signed-in user.
// Calling them at page load fired them BEFORE Firebase finished restoring the
// session, so every one came back "Missing or insufficient permissions".
// onAuthStateChanged calls startDataLoads() instead, once there's a real user.
let dataLoadsStarted = false;
function startDataLoads() {
  if (dataLoadsStarted) return;
  dataLoadsStarted = true;
  loadCourses();
  loadKPIs();
  loadCalendarEvents();
  loadRoleplays();
  loadBlogs();
  loadRubrics();
  loadPartners();
}
// This one touches no network, so it can run immediately.
populateAssociationsDatalist();

// ========================= COURSES LOAD =========================
// Courses live in the "courses" collection in Firestore so admin edits are
// saved permanently for every user. courses.json seeds the database the first
// time (see adminSeedCourses) or acts as an offline fallback.
async function loadCourses() {
  try {
    const snap = await getDocs(collection(db, "courses"));
    if (!snap.empty) {
      courses = snap.docs.map((d, i) => normalizeCourse(d.data(), i));
      // A hidden course stays out of the catalog, the dashboard, the planner,
      // and practice exams. Admins keep seeing it so they can finish building
      // it and unhide it when it's ready.
      if (!isAdmin(currentUser)) courses = courses.filter(c => !c.hidden);
      coursesLoaded = true;
      renderCourseGrid();
      renderFeaturedCourses();
      renderPlannerForm();
      if (document.getElementById("admin")?.classList.contains("active")) renderAdminPanel();
      return;
    }
  } catch (e) {
    console.error("Failed to load courses from Firestore:", e);
  }

  try {
    const r = await fetch("courses.json");
    if (!r.ok) throw new Error(`courses.json returned ${r.status}`);
    const data = await r.json();
    courses = data.map(normalizeCourse);
    coursesLoaded = true;
    renderCourseGrid();
    renderFeaturedCourses();
    renderPlannerForm();
  } catch (err) {
    console.error("Failed to load courses:", err);
    showLoadError(
      "We couldn't load the course catalog. Check that courses.json exists and that Firestore rules allow reading the 'courses' collection."
    );
  }
}

// ========================= PARTNERS =========================
async function loadPartners() {
  try {
    const snap = await getDocs(collection(db, "partners"));
    partners = snap.docs.map(d => d.data());
  } catch (e) {
    console.error("Failed to load partners:", e);
  }
  partnersLoaded = true;
  document.getElementById("nav-advisor")?.classList.toggle("hidden", !isAdvisor(currentUser));
  if (document.getElementById("profile")?.classList.contains("active")) renderProfile();
  if (adminActiveSubTab === "partners" && document.getElementById("admin")?.classList.contains("active")) renderAdminPartnersSection();
}

function partnerRecord() {
  return partners.find(p => p.id === userData?.partnerId) || null;
}
function isAdvisor(user) {
  return !!user && partners.some(p => (p.advisorEmails || []).includes(user.email));
}
function advisorPartner(user) {
  return user ? partners.find(p => (p.advisorEmails || []).includes(user.email)) || null : null;
}

window.redeemPartnerCode = async function() {
  const input = document.getElementById("partnerCodeInput");
  const code = input.value.trim().toUpperCase();
  if (!code) return;

  const match = partners.find(p => (p.accessCode || "").toUpperCase() === code);
  if (!match) return alert("That code isn't valid — check with your advisor or chapter officer.");

  // The code already says where the student is, so fill it in for them rather
  // than making them retype it. A chapter code fills DECA Chapter; an
  // association code fills DECA Association; a district code fills neither,
  // since a district isn't either one. Both fields stay editable, and
  // redeeming a code overwrites whatever was typed there before.
  // partnerCode goes along with partnerId so the Firestore rules can confirm
  // the student actually entered this partner's code — without it, anyone
  // could set partnerId to any chapter's id from the console.
  const updates = { partnerId: match.id, partnerCode: match.accessCode };
  if (match.type === "association") updates.association = cleanProfileText(match.name, MAX_ASSOCIATION);
  else if (match.type !== "district") updates.chapter = cleanProfileText(match.name, MAX_CHAPTER);

  try {
    await updateDoc(doc(db, "users", currentUser.uid), updates);
    Object.assign(userData, updates);
    syncLeaderboard();
    document.getElementById("nav-advisor")?.classList.toggle("hidden", !isAdvisor(currentUser));
    input.value = "";
    renderProfile();

    const filled = updates.chapter
      ? ` Your DECA Chapter is now set to ${match.name} — change it below if that's not exactly how you'd write it.`
      : updates.association
        ? ` Your DECA Association is now set to ${match.name} — change it below if needed.`
        : "";
    alert(`You're in! ${match.name} features unlocked.${filled}`);
  } catch (e) {
    console.error("Failed to redeem partner code:", e);
    alert("Couldn't save that — check the console.");
  }
};

function normalizeCourse(course, courseIndex = 0) {
  return {
    color: [
      "#22c55e", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4"
    ][courseIndex % 6],
    level: "Beginner",
    duration: "Self-paced",
    ...course,
    lessons: (course.lessons || []).map((lesson, lessonIndex) => ({
      id: lesson.id || `${course.id}-lesson-${lessonIndex + 1}`,
      xp: lesson.xp || 25,
      duration: lesson.duration || "10 min",
      ...lesson
    }))
  };
}

// ========================= KPI LOAD =========================
// The full DECA Marketing Career Cluster PI list lives in kpis.json (static,
// free to serve). Firestore's "kpis" collection holds ONLY admin changes —
// edited study notes, brand-new PIs, and { id, hidden: true } markers — so
// student page loads cost almost no Firestore reads.
// Every PI file the site loads. Add a cluster by dropping its JSON next to
// index.html and adding the filename here — nothing else needs to change.
const KPI_FILES = ["kpis.json", "kpis-finance.json"];

async function loadKPIs() {
  let base = [];

  const files = await Promise.all(KPI_FILES.map(async name => {
    try {
      const r = await fetch(name);
      if (!r.ok) throw new Error(`${name} returned ${r.status}`);
      return await r.json();
    } catch (e) {
      console.error(`Failed to load ${name}:`, e);
      return [];
    }
  }));

  // The Business Administration Core is shared across clusters, so the same PI
  // code shows up in several files. Merge on the code rather than the id: keep
  // one entry, prefer whichever copy actually has study notes, and collect
  // every cluster it appears in.
  const byCode = new Map();
  files.flat().forEach(k => {
    if (!k || !k.id) return;
    const key = k.code || k.id;
    const prev = byCode.get(key);
    if (!prev) { byCode.set(key, { ...k, appearsIn: [...(k.appearsIn || [])] }); return; }

    const prevHasNotes = !!(prev.explanation || prev.sampleAnswer);
    const nextHasNotes = !!(k.explanation || k.sampleAnswer);
    const merged = (!prevHasNotes && nextHasNotes) ? { ...prev, ...k } : { ...k, ...prev };
    merged.appearsIn = [...new Set([...(prev.appearsIn || []), ...(k.appearsIn || [])])];
    byCode.set(key, merged);
  });

  base = [...byCode.values()];
  if (!base.length) base = KPI_SEED;

  let overrides = [];
  try {
    const snap = await getDocs(collection(db, "kpis"));
    overrides = snap.docs.map(d => d.data());
  } catch (e) {
    console.error("Failed to load KPI overrides from Firestore:", e);
  }

  const byId = new Map(base.map(k => [k.id, k]));
  overrides.forEach(o => {
    if (!o || !o.id) return;
    if (o.hidden) byId.delete(o.id);
    else byId.set(o.id, { ...(byId.get(o.id) || {}), ...o });
  });

  kpis = [...byId.values()];
  kpisLoaded = true;
  renderKPIList();
  if (document.getElementById("admin")?.classList.contains("active")) renderAdminPanel();
}

// ========================= RENDER ALL =========================
function renderAll() {
  if (!userData) return;
  renderSidebar();
  renderDashboard();
  renderCourseGrid();
  renderProfile();
  renderLeaderboard();
  renderPlannerForm();
  if (isAdmin(currentUser)) renderAdminPanel();
}

// ========================= SIDEBAR =========================
function renderSidebar() {
  const animal = getAnimalForXP(userData.xp);

  let prevXP = 0;
  if (animal.index > 0) prevXP = ANIMALS[animal.index - 1].xpNeeded;
  const tierXP = animal.xpNeeded === Infinity ? 999 : animal.xpNeeded - prevXP;
  const fill = animal.xpNeeded === Infinity ? 100 : Math.min(100, ((userData.xp - prevXP) / tierXP) * 100);

  document.getElementById("saName").textContent = animal.name;
  document.getElementById("saXp").textContent = `${userData.xp} / ${animal.xpNeeded === Infinity ? "MAX" : animal.xpNeeded} XP`;
  document.getElementById("saFill").style.width = fill + "%";
}

// ========================= DASHBOARD =========================
function renderDashboard() {
  const animal = getAnimalForXP(userData.xp);
  const next = ANIMALS[Math.min(animal.index + 1, ANIMALS.length - 1)];

  // Greeting
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Morning" : hour < 17 ? "Good Afternoon" : "Evenin";
  const name = (userData.displayName || "Farmer").split(" ")[0];
  document.getElementById("dashGreeting").textContent = `${greeting}, ${name}! `;

  // Stats (animated roll-up)
  f4gCountUp(document.getElementById("statXP"), userData.xp);
  f4gCountUp(document.getElementById("statStreak"), userData.streak, 600);
  document.getElementById("statAnimalName").textContent = animal.name;
  f4gCountUp(document.getElementById("statLessons"), (userData.completedLessons || []).length, 600);

  // Animal card
  document.getElementById("acName").textContent = animal.name;
  document.getElementById("acTagline").textContent = `"${animal.tagline}"`;
  document.getElementById("acLevel").textContent = `Level ${animal.level}`;
  document.getElementById("acNextName").textContent = next.name;
  document.getElementById("acXP").textContent = userData.xp;

  let prevXP = animal.index > 0 ? ANIMALS[animal.index - 1].xpNeeded : 0;
  const tierXP = animal.xpNeeded === Infinity ? 999 : animal.xpNeeded - prevXP;
  const fill = animal.xpNeeded === Infinity ? 100 : Math.min(100, ((userData.xp - prevXP) / tierXP) * 100);
  document.getElementById("acXPBar").style.width = fill + "%";
  document.getElementById("acXPNeeded").textContent =
    animal.xpNeeded === Infinity ? "MAX LEVEL!" : `${animal.xpNeeded - userData.xp} XP to evolve`;

  renderFeaturedCourses();
  renderStreakWidget();
  renderBadgesWidget();
}

function renderFeaturedCourses() {
  const container = document.getElementById("featuredCourses");
  if (!container || !courses.length) return;

  const withLessons = courses.filter(c => c.lessons.length > 0);
  const scored = withLessons.map(c => ({ course: c, ...courseProgress(c) }));

  const started = scored.filter(r => r.done > 0);
  const inProgress = started.filter(r => r.pct < 100).sort((a, b) => b.pct - a.pct);
  const finished = started.filter(r => r.pct === 100);
  const show = [...inProgress, ...finished].slice(0, 5);

  // Heading above this list (the Dashboard's "Courses" title).
  const heading = document.querySelector("#dashboard .dash-left .section-title");

  if (!show.length) {
    // Nothing started yet — suggest the courses with the most content.
    const picks = [...scored].sort((a, b) => b.total - a.total).slice(0, 4);
    if (heading) heading.textContent = "Start here";

    container.innerHTML = picks.length
      ? `<div class="page-sub" style="margin:-6px 0 14px;">You haven't started a course yet. These are good places to begin.</div>`
      : `<div class="admin-empty-state">No courses available yet — check back soon.</div>`;

    picks.forEach(r => container.appendChild(pastureRow(r.course, r.pct, true)));
    return;
  }

  if (heading) heading.textContent = inProgress.length ? "Continue where you left off" : "Your courses";
  container.innerHTML = "";
  show.forEach(r => container.appendChild(pastureRow(r.course, r.pct, false)));
}

// One row in the dashboard course list.
function pastureRow(course, pct, isSuggestion) {
  const unitCount = buildUnits(course).length;
  const row = document.createElement("div");
  row.className = "pasture-row";
  row.onclick = () => openCourse(course.id);
  row.innerHTML = `
    <div class="pasture-icon" style="background:${course.color}22;color:${course.color};">${icon(groupIcon(course.group))}</div>
    <div class="pasture-info">
      <div class="pasture-title">${course.title}</div>
      <div class="pasture-pct">${isSuggestion ? `${unitCount} units · not started` : `${pct}% complete`}</div>
      <div class="pasture-bar-outer">
        <div class="pasture-bar-inner" style="width:${pct}%;background:${course.color || "#22c55e"};"></div>
      </div>
    </div>
    <div class="pasture-arrow">${isSuggestion ? "Start ›" : "›"}</div>
  `;
  return row;
}

function renderStreakWidget() {
  const days = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
  const todayIdx = (new Date().getDay() + 6) % 7; // 0=Mon
  const container = document.getElementById("streakDays");
  if (!container) return;
  container.innerHTML = "";

  days.forEach((d, i) => {
    const isToday = i === todayIdx;
    const done = userData.streak > 0 && i <= todayIdx;
    const div = document.createElement("div");
    div.className = "streak-day";
    div.innerHTML = `
      <div class="streak-circle ${isToday ? "today" : done ? "done" : ""}">${d[0]}</div>
      <div class="streak-day-label">${d}</div>
    `;
    container.appendChild(div);
  });

  document.getElementById("streakNum").textContent = userData.streak;
  document.getElementById("bestStreakBadge").textContent = `Best: ${userData.bestStreak || 0}d`;
  document.getElementById("streakMsg").textContent =
    userData.streak > 0 ? `${userData.streak} day streak! Keep it up! ` : "Start your streak today! ";
}

function renderBadgesWidget() {
  const container = document.getElementById("dashBadges");
  if (!container) return;
  container.innerHTML = "";

  const earned = userData.earnedBadges || [];
  const unlocked = checkNewBadges();
  const all = [...earned, ...unlocked.filter(b => !earned.includes(b))];

  BADGES.forEach(badge => {
    const has = all.includes(badge.id);
    const div = document.createElement("div");
    div.className = "badge-item";
    div.innerHTML = `
      <div class="badge-icon-wrap ${has ? "unlocked" : "locked"}">${icon(badge.icon)}</div>
      <div class="badge-name">${badge.name}</div>
    `;
    container.appendChild(div);
  });

  const earnedCount = all.filter(id => BADGES.find(b => b.id === id)).length;
  document.getElementById("badgeMsg").style.display = earnedCount > 0 ? "none" : "block";
}

// ========================= COURSE GRID =========================
function renderCourseGrid() {
  const container = document.getElementById("courseGrid");
  if (!container) return;

  if (!coursesLoaded) {
    container.innerHTML = `<div class="lb-loading">Loading courses... </div>`;
    return;
  }

  if (!courses.length) {
    container.innerHTML = `<div class="lb-loading">No courses found. </div>`;
    return;
  }

  const filterContainer = document.getElementById("categoryFilters");
  if (filterContainer && filterContainer.children.length === 0) {
    // Fixed category list, plus anything an admin-added course introduces.
    const extras = courses
      .map(courseCategory)
      .filter(cat => cat && !COURSE_CATEGORIES.includes(cat));
    const cats = ["All Courses", ...COURSE_CATEGORIES, ...new Set(extras)];
    cats.forEach(cat => {
      const btn = document.createElement("button");
      btn.className = "cat-btn" + (cat === "All Courses" ? " active" : "");
      btn.textContent = cat;
      btn.onclick = () => {
        document.querySelectorAll(".cat-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        filterCourses();
      };
      filterContainer.appendChild(btn);
    });
  }

  renderFilteredCourses(courses);
}

window.filterCourses = function() {
  const q = document.getElementById("courseSearch")?.value.toLowerCase() || "";
  const activeCat = document.querySelector(".cat-btn.active")?.textContent || "All Courses";
  const filtered = courses.filter(c => {
    const matchCat = activeCat === "All Courses" || courseCategory(c) === activeCat;
    const matchQ = c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q);
    return matchCat && matchQ;
  });
  renderFilteredCourses(filtered);
};

function renderFilteredCourses(list) {
  const container = document.getElementById("courseGrid");
  if (!container) return;
  container.innerHTML = "";

  list.forEach(course => {
    const { pct } = courseProgress(course);
    const unitCount = buildUnits(course).length;

    const card = document.createElement("div");
    card.className = "course-card-new";
    card.onclick = () => openCourse(course.id);
    card.innerHTML = `
      <div class="cc-body">
        <div class="cc-icon" style="background:${course.color}22;color:${course.color};">${icon(groupIcon(course.group))}</div>
        <div class="cc-title">${course.title}${course.hidden ? `<span class="cc-hidden-tag">Hidden</span>` : ""}</div>
        <div class="cc-desc">${course.description}</div>
        <div class="cc-meta">
          <span> ${unitCount} ${unitCount === 1 ? "unit" : "units"}</span>
          <span> ${course.duration || "Self-paced"}</span>
        </div>
        <div class="cc-progress-bar">
          <div class="cc-progress-fill" style="width:${pct}%;background:${course.color};"></div>
        </div>
        <div class="cc-footer">
          <span class="cc-pct">${pct}% complete</span>
          <span class="cc-start">${pct > 0 ? "Continue" : "Start Learning"} ›</span>
        </div>
      </div>
    `;
    container.appendChild(card);
  });

  if (list.length === 0) {
    const activeCat = document.querySelector(".cat-btn.active")?.textContent || "All Courses";
    const q = document.getElementById("courseSearch")?.value.trim() || "";
    container.innerHTML = q
      ? `<div class="lb-loading">No courses match "${esc(q)}".</div>`
      : `<div class="lb-loading">No courses in ${esc(activeCat)} yet — we're building them out. Check back soon.</div>`;
  }
}

// ========================= OPEN COURSE (unit list) =========================
// One row per unit. Everything inside a unit — video, practice questions or
// activity, article — opens together in the unit view, behind a tab bar.
window.openCourse = function(id) {
  trackerStop();
  currentCourseId = id;
  currentUnitKey = null;
  const course = courses.find(c => c.id === id);
  if (!course) return;

  const bookmarked = userData?.bookmarkedLessons || [];
  showTab("lessonView");

  const units = buildUnits(course);

  const examQuestionCount = courseUsesActivities(course) ? 0 : course.lessons
    .filter(l => l.type === "quiz")
    .reduce((sum, l) => sum + (l.questions?.length || 0), 0);

  const container = document.getElementById("lessonViewContent");
  container.innerHTML = `
    <div class="lesson-view-wrap">
      <div class="lv-back" onclick="showTab('courses')">← Back to Courses</div>
      <div class="lv-header">
        <h1>${course.title}</h1>
        <div class="lv-desc">${course.description}</div>
      </div>
      ${courseIsComplete(course) ? `
        <div class="cert-cta">
          <div>
            <div class="cert-cta-title">${icon("award")} Course complete</div>
            <div class="cert-cta-desc">You've finished every unit in ${course.title}. Grab your certificate.</div>
          </div>
          <button class="btn-primary" onclick="downloadCertificate('${course.id}')">Download Certificate →</button>
        </div>
      ` : ""}
      ${examQuestionCount >= 10 ? `
        <div class="exam-cta">
          <div>
            <div class="exam-cta-title">${icon("timer")} Practice Exam</div>
            <div class="exam-cta-desc">Take a full timed exam pulled from all ${examQuestionCount} practice questions in this course.</div>
          </div>
          <button class="btn-primary" onclick="openExamSetup('${course.id}')">Take Practice Exam →</button>
        </div>
      ` : ""}
      <div class="lessons-list">
        ${units.map(unit => unitRowHtml(course, unit, bookmarked)).join("")
          || `<div class="admin-empty-state">No units in this course yet — check back soon.</div>`}
      </div>
    </div>
  `;
};

// The tabs a unit shows. Cluster courses: Video | Practice questions | Article.
// Activity courses: Video | Activity, plus Article only if one was added.
function unitTabsFor(unit) {
  if (unit.usesActivities) {
    const tabs = [
      { key: "video",    label: "Video",    iconName: "play" },
      { key: "activity", label: "Activity", iconName: "pencil" }
    ];
    if (unit.article) tabs.push({ key: "article", label: "Article", iconName: "file" });
    return tabs;
  }
  return [
    { key: "video",    label: "Video",              iconName: "play" },
    { key: "practice", label: "Practice questions", iconName: "quiz" },
    { key: "article",  label: "Article",            iconName: "file" }
  ];
}

function unitRowHtml(course, unit, bookmarked) {
  const parts = unitTabsFor(unit).map(t => ({ key: t.key, label: t.label, lesson: unitLessonForTab(unit, t.key) }));

  // Locked unit: it still shows in the list so students see what's planned,
  // it just doesn't open.
  if (unit.comingSoon) {
    return `
      <div class="lesson-row unit-row coming-soon" onclick="unitComingSoonNotice()">
        <div class="lr-status pending">${unit.number}</div>
        <div class="lr-info">
          <div class="lr-title">${unit.title}</div>
          <div class="unit-chips"><span class="unit-chip soon">Not published yet</span></div>
        </div>
        <span class="lr-soon">Coming soon</span>
      </div>
    `;
  }

  // Locked until the earlier units' practice questions are passed.
  const lock = unitLockInfo(course, unit);
  if (lock.locked) {
    return `
      <div class="lesson-row unit-row coming-soon" onclick="unitLockedNotice('${course.id}', '${unit.key}')">
        <div class="lr-status pending">${unit.number}</div>
        <div class="lr-info">
          <div class="lr-title">${unit.title}</div>
          <div class="unit-chips"><span class="unit-chip soon">Pass the practice questions in ${esc(lock.blocker.title)} to unlock</span></div>
        </div>
        <span class="lr-soon">Locked</span>
      </div>
    `;
  }

  const allDone = unit.lessons.length > 0 && unit.lessons.filter(l => !l.comingSoon).every(l => unitPartDone(l));
  const bookmarkTarget = (unit.video || unit.activity || unit.quiz || unit.article)?.id || "";
  const isBookmarked = bookmarked.includes(bookmarkTarget);

  const chips = parts.map(p => {
    if (!p.lesson) return `<span class="unit-chip missing">${p.label}</span>`;
    if (p.lesson.comingSoon) return `<span class="unit-chip soon">${p.label} — soon</span>`;
    return `<span class="unit-chip ${unitPartDone(p.lesson) ? "done" : ""}">${
      unitPartDone(p.lesson) ? icon("check") : ""
    }${p.label}</span>`;
  }).join("");

  return `
    <div class="lesson-row unit-row ${allDone ? "done" : ""}" onclick="openUnit('${course.id}', '${unit.key}')">
      <div class="lr-status ${allDone ? "completed" : "pending"}">${allDone ? "✓" : unit.number}</div>
      <div class="lr-info">
        <div class="lr-title">${unit.title}</div>
        <div class="unit-chips">${chips}</div>
      </div>
      <button class="bookmark-btn ${isBookmarked ? "active" : ""}" onclick="event.stopPropagation(); toggleLessonBookmark('${bookmarkTarget}')" title="${isBookmarked ? "Remove bookmark" : "Bookmark this unit"}">${icon(isBookmarked ? "bookmarkFilled" : "bookmark")}</button>
      <span class="lr-xp">+${unit.xp} XP</span>
      <span class="lr-arrow">›</span>
    </div>
  `;
}

window.openUnit = function(courseId, unitKey, tab) {
  const course = courses.find(c => c.id === courseId);
  const unit = findUnit(courseId, unitKey);
  if (!course || !unit) return;
  if (unit.comingSoon) return unitComingSoonNotice();
  if (unitLockInfo(course, unit).locked) return unitLockedNotice(courseId, unitKey);

  currentCourseId = courseId;
  currentUnitKey = unitKey;

  // Land on the first tab that actually has something in it.
  const available = unitTabsFor(unit).map(t => t.key).filter(t => unitLessonForTab(unit, t));
  currentUnitTab = tab && available.includes(tab) ? tab : (available[0] || "video");

  showTab("lessonView");

  document.getElementById("lessonViewContent").innerHTML = `
    <div class="unit-view-wrap">
      <div class="lv-back" onclick="openCourse('${course.id}')">← ${course.title}</div>
      <div class="unit-view-head">
        <h1>${unit.title}</h1>
        <div class="unit-view-meta">${unit.lessons.length} ${unit.lessons.length === 1 ? "part" : "parts"} · ${unit.xp} XP total</div>
      </div>
      <div class="unit-tabs" id="unitTabs" role="tablist"></div>
      <div class="unit-pane" id="unitPane"></div>
    </div>
  `;

  renderUnitTabs();
  renderUnitPane();
  window.scrollTo({ top: 0, behavior: "smooth" });
};

function unitLessonForTab(unit, tab) {
  if (tab === "practice") return unit.quiz;
  if (tab === "article") return unit.article;
  if (tab === "activity") return unit.activity;
  return unit.video;
}

window.switchUnitTab = function(tab) {
  activityFlush();
  currentUnitTab = tab;
  renderUnitTabs();
  renderUnitPane();
};

function renderUnitTabs() {
  const bar = document.getElementById("unitTabs");
  const unit = findUnit(currentCourseId, currentUnitKey);
  if (!bar || !unit) return;

  bar.innerHTML = unitTabsFor(unit).map(t => {
    const lesson = unitLessonForTab(unit, t.key);
    const done = unitPartDone(lesson);
    const soon = lessonComingSoon(lesson);
    return `
      <button class="unit-tab ${t.key === currentUnitTab ? "active" : ""} ${lesson ? "" : "empty"} ${soon ? "soon" : ""}"
              role="tab" aria-selected="${t.key === currentUnitTab}"
              onclick="switchUnitTab('${t.key}')">
        ${icon(done ? "check" : t.iconName)}<span>${t.label}</span>
      </button>
    `;
  }).join("");
}

function renderUnitPane() {
  trackerStop();
  const pane = document.getElementById("unitPane");
  const course = courses.find(c => c.id === currentCourseId);
  const unit = findUnit(currentCourseId, currentUnitKey);
  if (!pane || !course || !unit) return;

  if (currentUnitTab === "activity") {
    if (lessonComingSoon(unit.activity)) { pane.innerHTML = comingSoonPaneHtml(); return; }
    if (!unit.activity || !activityAnswerable(unit.activity).length) {
      pane.innerHTML = emptyPaneHtml("The activity for this unit is coming soon.");
      return;
    }
    currentLesson = unit.activity;
    trackerStart(`activity:${unit.activity.id}`);
    renderActivityPane(course, unit.activity, pane);
    return;
  }

  if (currentUnitTab === "practice") {
    if (lessonComingSoon(unit.quiz)) { pane.innerHTML = comingSoonPaneHtml(); return; }
    if (!unit.quiz) {
      pane.innerHTML = emptyPaneHtml("Practice questions for this unit are coming soon.");
      return;
    }
    currentLesson = unit.quiz;
    openQuiz(course, unit.quiz, true);
    return;
  }

  if (currentUnitTab === "article") {
    if (lessonComingSoon(unit.article)) { pane.innerHTML = comingSoonPaneHtml(); return; }
    if (!unit.article || !unit.article.url) {
      pane.innerHTML = emptyPaneHtml("The reading for this unit hasn't been added yet.");
      return;
    }
    currentLesson = unit.article;
    trackerStart(`article:${unit.article.id}`);
    pane.innerHTML = unitArticleHtml(unit.article);
    return;
  }

  if (lessonComingSoon(unit.video)) { pane.innerHTML = comingSoonPaneHtml(); return; }
  if (!unit.video || !unit.video.url) {
    pane.innerHTML = emptyPaneHtml("The video for this unit hasn't been added yet.");
    return;
  }
  currentLesson = unit.video;
  trackerStart(`video:${unit.video.id}`);
  pane.innerHTML = unitVideoHtml(unit.video);
}

function emptyPaneHtml(message) {
  return `<div class="admin-empty-state">${message}</div>`;
}

function comingSoonPaneHtml() {
  return `<div class="admin-empty-state coming-soon-pane">This lesson is coming soon!</div>`;
}

function youtubeIdFromUrl(url) {
  const raw = String(url || "");
  if (raw.includes("v=")) return raw.split("v=")[1].split("&")[0];
  if (raw.includes("youtu.be/")) return raw.split("youtu.be/")[1].split("?")[0];
  return raw.split("/").pop().split("?")[0];
}

function unitVideoHtml(lesson) {
  const isCompleted = unitPartDone(lesson);
  const videoId = youtubeIdFromUrl(lesson.url);

  return `
    <div class="video-container">
      <iframe src="https://www.youtube.com/embed/${esc(videoId)}" allowfullscreen></iframe>
    </div>
    <div class="vl-info">
      <div class="vl-meta">Video lesson · ${lesson.duration} · +${lesson.xp} XP on completion</div>
      <button class="complete-btn" id="completeBtn" onclick="completeLesson('${lesson.id}', ${lesson.xp})" ${isCompleted || xpPendingLesson(lesson.id) ? "disabled" : ""}>
        ${isCompleted ? "✓ Completed" : xpPendingLesson(lesson.id) ? "Pending review" : "Mark as Complete (+" + lesson.xp + " XP)"}
      </button>
    </div>
  `;
}

// PDF articles. iOS Safari refuses to render a PDF inside <object>, so the
// open/download buttons sit ABOVE the viewer — on a phone they're the real
// way in, not a fallback.
function unitArticleHtml(lesson) {
  const isCompleted = unitPartDone(lesson);
  const url = esc(lesson.url);

  return `
    <div class="unit-pdf-actions">
      <a class="unit-pdf-link" href="${url}" target="_blank" rel="noopener">${icon("external")} Open in new tab</a>
      <a class="unit-pdf-link" href="${url}" download>${icon("download")} Download PDF</a>
    </div>
    <object class="unit-pdf" data="${url}" type="application/pdf">
      <div class="admin-empty-state">Your browser can't show the PDF inline — use the buttons above to read it.</div>
    </object>
    <div class="vl-info">
      <div class="vl-meta">Article · ${lesson.duration} · +${lesson.xp} XP on completion</div>
      <button class="complete-btn" id="completeBtn" onclick="completeLesson('${lesson.id}', ${lesson.xp})" ${isCompleted || xpPendingLesson(lesson.id) ? "disabled" : ""}>
        ${isCompleted ? "✓ Completed" : xpPendingLesson(lesson.id) ? "Pending review" : "Mark as Read (+" + lesson.xp + " XP)"}
      </button>
    </div>
  `;
}

// ========================================================================
// ========================= ACTIVITIES ===================================
// ========================================================================
// Non-cluster courses replace practice questions with an interactive
// worksheet. The worksheet's questions live on the lesson itself, in the
// course doc, so the admin Courses editor manages them like everything else:
//
//   { id: "<unit>-activity", type: "activity", title, xp, duration,
//     activityTitle, instructions,
//     fields: [{ id, type, label, help, options }] }
//
//   field types: section (a heading, no answer), short, long, choice, checklist
//
// A student's answers save to  users/{uid}/activities/{lessonId}  as they
// type (a short pause after the last keystroke). A copy also goes to this
// browser's localStorage, so nothing is lost if the connection drops
// mid-sentence — whichever copy is newer wins when the worksheet reopens.
//
// Answers are keyed by field id, not by position, so an admin can reword,
// reorder, or add questions later without scrambling anyone's answers.

const ACTIVITY_FIELD_TYPES = {
  short: "Short answer",
  long: "Paragraph",
  choice: "Multiple choice",
  checklist: "Checkboxes",
  section: "Section heading"
};
const ACTIVITY_SAVE_DELAY = 800;

function activityAnswerable(lesson) {
  return (lesson?.fields || []).filter(f => f.type !== "section");
}

function activityRef(lessonId) {
  return doc(db, "users", currentUser.uid, "activities", lessonId);
}

function activityLocalKey(lessonId) {
  return `f4g-activity-${currentUser?.uid || "anon"}-${lessonId}`;
}
function activityLocalRead(lessonId) {
  try {
    const raw = localStorage.getItem(activityLocalKey(lessonId));
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}
function activityLocalWrite(lessonId, data) {
  try { localStorage.setItem(activityLocalKey(lessonId), JSON.stringify(data)); } catch (e) { /* storage off */ }
}

function activityIsAnswered(field, value) {
  if (field.type === "checklist") return Array.isArray(value) && value.length > 0;
  return String(value ?? "").trim().length > 0;
}

function activityProgress(lesson, answers) {
  const fields = activityAnswerable(lesson);
  const done = fields.filter(f => activityIsAnswered(f, (answers || {})[f.id])).length;
  return { done, total: fields.length };
}

function activityFieldHtml(f, val, num) {
  const help = f.help ? `<div class="act-help">${esc(f.help)}</div>` : "";
  if (f.type === "section") {
    return `<div class="act-section"><h3>${esc(f.label)}</h3>${help}</div>`;
  }

  const name = esc(f.id);
  const head = `<div class="act-q-label"><span class="act-q-num">${num}</span><span>${esc(f.label)}</span></div>${help}`;
  let input = "";

  if (f.type === "short") {
    input = `<input type="text" class="act-input" name="${name}" value="${esc(val || "")}" placeholder="Your answer" autocomplete="off">`;
  } else if (f.type === "long") {
    input = `<textarea class="act-input act-textarea" name="${name}" rows="5" placeholder="Your answer">${esc(val || "")}</textarea>`;
  } else if (f.type === "choice") {
    input = `<div class="act-options">${(f.options || []).map(o => `
      <label class="act-option"><input type="radio" name="${name}" value="${esc(o)}" ${val === o ? "checked" : ""}><span>${esc(o)}</span></label>
    `).join("")}</div>`;
  } else if (f.type === "checklist") {
    const picked = Array.isArray(val) ? val : [];
    input = `<div class="act-options">${(f.options || []).map(o => `
      <label class="act-option"><input type="checkbox" name="${name}" value="${esc(o)}" ${picked.includes(o) ? "checked" : ""}><span>${esc(o)}</span></label>
    `).join("")}</div>`;
  }

  const answered = activityIsAnswered(f, val) ? "answered" : "";
  return `<div class="act-q ${answered}" data-field="${name}">${head}${input}</div>`;
}

async function renderActivityPane(course, lesson, pane) {
  await activityFlush();
  pane.innerHTML = `<div class="admin-empty-state">Loading your worksheet...</div>`;

  let saved = null;
  try {
    const snap = await getDoc(activityRef(lesson.id));
    if (snap.exists()) saved = snap.data();
  } catch (e) {
    console.error("Couldn't load saved activity answers — check the Firestore rule for users/{uid}/activities:", e);
  }

  // They may have clicked away while that loaded.
  if (currentUnitTab !== "activity" || currentLesson?.id !== lesson.id || !document.body.contains(pane)) return;

  const local = activityLocalRead(lesson.id);
  let answers = saved?.answers || {};
  let unsyncedLocal = false;
  if (local && local.updatedAt && (!saved?.updatedAt || local.updatedAt > saved.updatedAt)) {
    answers = local.answers || {};
    unsyncedLocal = true;
  }

  activityState = { lesson, courseId: course.id, answers: { ...answers }, timer: null, pending: false };

  const isDone = unitPartDone(lesson);
  let num = 0;
  const fieldsHtml = (lesson.fields || []).map(f => {
    if (f.type !== "section") num++;
    return activityFieldHtml(f, answers[f.id], num);
  }).join("");

  pane.innerHTML = `
    <div class="act-wrap">
      <div class="act-head">
        <div class="act-head-text">
          <div class="act-title">${esc(lesson.activityTitle || stripUnitSuffix(lesson.title))}</div>
          ${lesson.instructions ? `<div class="act-instructions">${esc(lesson.instructions)}</div>` : ""}
        </div>
        <div class="act-status" id="actStatus"></div>
      </div>
      <div class="act-progress">
        <div class="act-progress-row"><span id="actProgressText"></span><span id="actProgressPct"></span></div>
        <div class="quiz-pbar-outer"><div class="quiz-pbar-inner" id="actProgressBar" style="width:0%"></div></div>
      </div>
      <form class="act-form" id="actForm" onsubmit="return false;">
        ${fieldsHtml}
      </form>
      <div class="vl-info act-footer">
        <div class="vl-meta">Activity · ${lesson.duration} · +${lesson.xp} XP on completion · your answers save automatically</div>
        <button class="complete-btn" id="completeBtn" onclick="submitActivity()" ${isDone || xpPendingLesson(lesson.id) ? "disabled" : ""}>
          ${isDone ? "✓ Completed" : xpPendingLesson(lesson.id) ? "Pending review" : `Submit Activity (+${lesson.xp} XP)`}
        </button>
      </div>
    </div>
  `;

  const form = document.getElementById("actForm");
  form.addEventListener("input", activityChanged);
  form.addEventListener("change", activityChanged);

  activityUpdateProgress();
  activitySetStatus("saved");

  // Answers typed offline last time that never reached the database.
  if (unsyncedLocal) {
    activityState.pending = true;
    activityFlush();
  }
}

function activityCollect(form, lesson) {
  const fd = new FormData(form);
  const out = {};
  activityAnswerable(lesson).forEach(f => {
    out[f.id] = f.type === "checklist" ? fd.getAll(f.id) : (fd.get(f.id) || "");
  });
  return out;
}

function activityChanged() {
  const st = activityState;
  const form = document.getElementById("actForm");
  if (!st || !form) return;

  st.answers = activityCollect(form, st.lesson);
  st.pending = true;
  activityLocalWrite(st.lesson.id, { answers: st.answers, updatedAt: new Date().toISOString() });

  activitySetStatus("saving");
  activityUpdateProgress();

  clearTimeout(st.timer);
  st.timer = setTimeout(activityFlush, ACTIVITY_SAVE_DELAY);
}

// Writes whatever is waiting. Safe to call any time — it does nothing when
// there's nothing new to save.
async function activityFlush() {
  const st = activityState;
  if (!st || !st.pending || !currentUser) return;
  clearTimeout(st.timer);
  st.pending = false;

  const answers = { ...st.answers };
  const { done, total } = activityProgress(st.lesson, answers);

  try {
    await setDoc(activityRef(st.lesson.id), {
      lessonId: st.lesson.id,
      courseId: st.courseId,
      title: stripUnitSuffix(st.lesson.title),
      answers,
      answeredCount: done,
      totalCount: total,
      updatedAt: new Date().toISOString()
    }, { merge: true });
    if (activityState === st && !st.pending) activitySetStatus("saved");
  } catch (e) {
    console.error("Couldn't save activity answers:", e);
    st.pending = true; // try again on the next keystroke or Retry
    if (activityState === st) activitySetStatus("error");
  }
}

window.activityRetry = function() {
  if (!activityState) return;
  activityState.pending = true;
  activitySetStatus("saving");
  activityFlush();
};

function activitySetStatus(state) {
  const el = document.getElementById("actStatus");
  if (!el) return;
  el.className = `act-status ${state}`;
  if (state === "saving") el.innerHTML = `<span class="act-dot"></span> Saving...`;
  else if (state === "error") el.innerHTML = `${icon("alert")} Not saved <button type="button" onclick="activityRetry()">Retry</button>`;
  else el.innerHTML = `${icon("check")} Saved`;
}

function activityUpdateProgress() {
  const st = activityState;
  if (!st) return;
  const { done, total } = activityProgress(st.lesson, st.answers);
  const pct = total ? Math.round((done / total) * 100) : 0;

  const text = document.getElementById("actProgressText");
  const pctEl = document.getElementById("actProgressPct");
  const bar = document.getElementById("actProgressBar");
  if (text) text.textContent = `${done} of ${total} answered`;
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (bar) bar.style.width = `${pct}%`;

  activityAnswerable(st.lesson).forEach(f => {
    const box = document.querySelector(`.act-q[data-field="${CSS.escape(f.id)}"]`);
    if (!box) return;
    const ok = activityIsAnswered(f, st.answers[f.id]);
    box.classList.toggle("answered", ok);
    if (ok) box.classList.remove("act-missing");
  });
}

window.submitActivity = async function() {
  const st = activityState;
  if (!st) return;

  const blanks = activityAnswerable(st.lesson).filter(f => !activityIsAnswered(f, st.answers[f.id]));
  if (blanks.length) {
    blanks.forEach(f => document.querySelector(`.act-q[data-field="${CSS.escape(f.id)}"]`)?.classList.add("act-missing"));
    document.querySelector(`.act-q[data-field="${CSS.escape(blanks[0].id)}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    f4gNotice("Almost there", `${blanks.length} ${blanks.length === 1 ? "question is" : "questions are"} still blank. Answer every question to submit.`);
    return;
  }

  st.pending = true;
  await activityFlush();
  if (st.pending) {
    return alert("Your answers couldn't be saved, so the activity wasn't submitted. Check your connection and try again.");
  }

  try {
    await setDoc(activityRef(st.lesson.id), { submittedAt: new Date().toISOString() }, { merge: true });
  } catch (e) {
    console.error("Couldn't stamp the submission time:", e);
  }

  const btn = document.getElementById("completeBtn");
  const awarded = await completeLesson(st.lesson.id, st.lesson.xp);
  if (btn && awarded?.status === "counted") f4gBurstFrom(btn, 22);
};

// Leaving the page, switching apps on a phone, or closing the tab — save
// whatever was typed in the last fraction of a second.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") activityFlush();
});
window.addEventListener("pagehide", () => activityFlush());

// ========================= OPEN LESSON =========================
// Kept for bookmarks and analytics links — it now routes into the unit view
// and selects the right tab instead of opening a bare lesson page.
window.openLesson = function(courseId, lessonId) {
  const course = courses.find(c => c.id === courseId);
  const lesson = course?.lessons.find(l => l.id === lessonId);
  if (!course || !lesson) return;
  currentLesson = lesson;
  openUnit(courseId, unitKeyFor(lesson), tabForLesson(lesson));
};

// ========================= COMPLETE LESSON =========================
// Goes through awardXP(): time on the lesson is measured, and a suspiciously
// quick or bursty completion is held for admin review instead of counting.
// The XP always comes from the course data, never from the button's argument,
// so calling this from the console with a bigger number does nothing.
window.completeLesson = async function(lessonId) {
  if (!currentUser || !userData) return { status: "error" };
  if ((userData.completedLessons || []).includes(lessonId)) return { status: "done" };
  if (xpPendingLesson(lessonId)) return { status: "pending" };

  const found = findLessonById(lessonId);
  if (!found) return { status: "error" };
  const { lesson, course } = found;

  const kind = lesson.type === "article" ? "article" : lesson.type === "activity" ? "activity" : "video";
  const seconds = trackerSeconds(`${kind}:${lessonId}`);
  const minSec = kind === "activity"
    ? activityAnswerable(lesson).length * XPG.MIN_SEC_PER_FIELD
    : Math.max(XPG.MIN_WATCH_FLOOR_SEC, Math.round(durationMinutes(lesson.duration) * 60 * XPG.MIN_WATCH_FRACTION));

  try {
    const result = await awardXP({
      xp: Number(lesson.xp) || 0,
      type: kind,
      lessonId,
      title: `${stripUnitSuffix(lesson.title)} — ${course.title}`,
      detail: lesson.duration ? `Listed length ${lesson.duration}` : "",
      durationSec: seconds,
      minSec,
      completeLessonId: lessonId
    });

    if (result.status === "busy") return result;

    const btn = document.querySelector("#completeBtn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = result.status === "counted" ? "✓ Completed" : "Pending review";
    }
    renderSidebar();
    if (currentUnitKey) renderUnitTabs();
    renderDashboard();
    return result;
  } catch (e) {
    console.error("Failed to save lesson completion:", e);
    alert("Couldn't save your progress — check the console for details.");
    return { status: "error" };
  }
};

// ========================= QUIZ ENGINE =========================
// The quiz renders into the unit's tab pane when it's opened from a unit, and
// into the full lesson view otherwise (which is what the practice exam and any
// direct link still use).
function quizMount() {
  if (quizState.inUnit) {
    return document.getElementById("unitPane") || document.getElementById("lessonViewContent");
  }
  return document.getElementById("lessonViewContent");
}

function openQuiz(course, lesson, inUnit) {
  trackerReset(`quiz:${lesson.id}`);
  trackerStart(`quiz:${lesson.id}`);
  quizState = {
    course, lesson,
    questions: lesson.questions || [],
    current: 0,
    score: 0,
    answered: false,
    inUnit: !!inUnit
  };

  if (!quizState.questions.length) {
    const mount = quizMount();
    if (!mount) return;
    mount.innerHTML = quizState.inUnit
      ? emptyPaneHtml("This quiz doesn't have any questions yet. Check back soon!")
      : `<div class="quiz-wrap">
           <div class="quiz-back" onclick="openCourse('${course.id}')">← ${course.title}</div>
           <div class="admin-empty-state">This quiz doesn't have any questions yet. Check back soon!</div>
         </div>`;
    return;
  }

  renderQuizQuestion();
}

function renderQuizQuestion() {
  const { questions, current, lesson, course } = quizState;
  const q = questions[current];
  const pct = Math.round((current / questions.length) * 100);
  const mount = quizMount();
  if (!mount) return;

  const header = `
    <div class="quiz-header">
      ${quizState.inUnit ? "" : `<h2>${lesson.title}</h2>`}
      <div class="quiz-progress-row">
        <span>Question ${current + 1} of ${questions.length}</span>
        <span>Score: ${quizState.score}/${current}</span>
      </div>
      <div class="quiz-pbar-outer"><div class="quiz-pbar-inner" style="width:${pct}%"></div></div>
    </div>
  `;

  const card = `
    <div class="quiz-question-card">
      <div class="question-text">${q.q}</div>
      <div class="options-list">
        ${q.options.map((opt, i) => `
          <button class="option-btn" onclick="selectAnswer(${i})">${opt}</button>
        `).join("")}
      </div>
      <div class="explanation-box" id="explanationBox">${q.explanation || ""}</div>
      <button class="next-btn" id="nextBtn" onclick="nextQuestion()">
        ${current + 1 === questions.length ? "See Results" : "Next Question →"}
      </button>
    </div>
  `;

  mount.innerHTML = quizState.inUnit
    ? header + card
    : `<div class="quiz-wrap">
         <div class="quiz-back" onclick="openCourse('${course.id}')">← ${course.title}</div>
         ${header}${card}
       </div>`;
}

window.selectAnswer = function(idx) {
  if (quizState.answered) return;
  quizState.answered = true;

  const q = quizState.questions[quizState.current];
  const btns = document.querySelectorAll(".option-btn");
  btns.forEach((btn, i) => {
    btn.disabled = true;
    if (i === q.answer) btn.classList.add("correct");
    else if (i === idx) btn.classList.add("wrong");
  });

  if (idx === q.answer) {
    quizState.score++;
    f4gBurstFrom(btns[idx], 14);
  }

  const expBox = document.getElementById("explanationBox");
  if (expBox) expBox.classList.add("show");
  const nextBtn = document.getElementById("nextBtn");
  if (nextBtn) nextBtn.classList.add("show");
};

window.nextQuestion = function() {
  quizState.current++;
  quizState.answered = false;
  if (quizState.current >= quizState.questions.length) {
    renderQuizResults();
  } else {
    renderQuizQuestion();
  }
};

async function renderQuizResults() {
  const { score, questions, lesson, course } = quizState;
  const pct = Math.round((score / questions.length) * 100);
  const passed = pct >= 60;

  // How long this attempt took (time the quiz was open with the tab visible).
  const trackKey = `quiz:${lesson.id}`;
  const secs = trackerSeconds(trackKey);
  trackerStop();

  // XP is earned once per quiz: in full the first time you pass it, or a small
  // participation amount on a first attempt that fails. Replays still save
  // your score, they just don't add XP again.
  const completedBefore = (userData?.completedLessons || []).includes(lesson.id);
  const attemptedBefore = userData?.quizScores?.[lesson.id] != null;
  const waiting = xpPending("quiz", lesson.id);
  const partial = Math.round(lesson.xp * 0.3);
  let xpEarned = 0;
  if (!completedBefore && !waiting) {
    if (passed) xpEarned = Math.max(0, lesson.xp - (attemptedBefore ? partial : 0));
    else xpEarned = attemptedBefore ? 0 : partial;
  }
  const xpNote = completedBefore ? "You've already earned XP on this quiz — replays don't add more."
    : waiting ? "XP for this quiz is waiting on admin review."
    : xpEarned === 0 ? "XP for this quiz was already counted on an earlier attempt."
    : "";

  const mount = quizMount();
  const results = `
    <div class="quiz-results">
      <div class="results-title">${pct === 100 ? "Perfect Score!" : pct >= 80 ? "Great Job!" : pct >= 60 ? "Good Work!" : "Keep Studying!"}</div>
      <div class="results-score">${score} / ${questions.length} correct (${pct}%)</div>
      <div class="results-xp" id="quizXpLine">${xpEarned > 0 ? `+${xpEarned} XP Earned ` : esc(xpNote)}</div>
      <div class="results-btns">
        <button class="btn-primary" onclick="retakeQuiz()">Retake Quiz</button>
        <button class="btn-primary" onclick="openCourse('${course.id}')">Back to Course</button>
      </div>
    </div>
  `;
  if (mount) mount.innerHTML = quizState.inUnit ? results : `<div class="quiz-wrap">${results}</div>`;

  if (pct >= 80) {
    const card = document.querySelector(".quiz-results");
    if (card) f4gBurstFrom(card, pct === 100 ? 40 : 26);
  }

  if (!userData) return;

  try {
    // Progress that doesn't touch XP is saved straight away.
    const userRef = doc(db, "users", currentUser.uid);
    const attempts = (userData.completedQuizzes || 0) + 1;
    await updateDoc(userRef, { completedQuizzes: attempts, [`quizScores.${lesson.id}`]: pct });
    userData.completedQuizzes = attempts;
    userData.quizScores = { ...(userData.quizScores || {}), [lesson.id]: pct };

    const completesIt = !completedBefore && !waiting && passed;
    if (xpEarned > 0 || completesIt) {
      const award = await awardXP({
        xp: xpEarned,
        type: "quiz",
        lessonId: lesson.id,
        title: `${stripUnitSuffix(lesson.title)} — ${course.title}`,
        detail: `${score}/${questions.length} correct (${pct}%)`,
        durationSec: secs,
        minSec: questions.length * XPG.MIN_SEC_PER_QUESTION,
        score: pct,
        completeLessonId: completesIt ? lesson.id : null
      });
      const line = document.getElementById("quizXpLine");
      const text = xpgOutcomeText(award, xpEarned);
      if (line && text) line.textContent = text;
    }

    unitGateNotice(course, lesson, passed, completedBefore);
    renderSidebar();
    if (currentUnitKey) renderUnitTabs();
    renderDashboard();
  } catch (e) {
    console.error("Failed to save quiz results:", e);
  }
}

window.retakeQuiz = function() {
  trackerReset(`quiz:${quizState.lesson.id}`);
  trackerStart(`quiz:${quizState.lesson.id}`);
  quizState.current = 0;
  quizState.score = 0;
  quizState.answered = false;
  renderQuizQuestion();
};

// ========================= BADGES CHECK =========================
function checkNewBadges() {
  if (!userData || !courses) return [];
  return BADGES.filter(b => b.check(userData, courses)).map(b => b.id);
}

async function checkAndAwardBadges() {
  if (!currentUser || !userData) return;
  const earned = userData.earnedBadges || [];
  const shouldHave = checkNewBadges();
  const newOnes = shouldHave.filter(id => !earned.includes(id));
  if (!newOnes.length) return;

  try {
    const updated = [...earned, ...newOnes];
    await updateDoc(doc(db, "users", currentUser.uid), { earnedBadges: updated });
    userData.earnedBadges = updated;

    const badge = BADGES.find(b => b.id === newOnes[0]);
    if (badge) {
      setTimeout(() => {
        document.getElementById("badgeModalIcon").innerHTML = ICONS[badge.icon] || "";
        document.getElementById("badgeModalName").textContent = badge.name;
        document.getElementById("badgeModalDesc").textContent = badge.desc;
        document.getElementById("badgeModal").classList.remove("hidden");
        f4gBurst(window.innerWidth / 2, window.innerHeight / 2, 36, 210);
      }, 1200);
    }
  } catch (e) {
    console.error("Failed to award badges:", e);
  }
}

// ========================= LEADERBOARD =========================
// Reads the "leaderboard" collection — the small public projection — never
// the full user documents.
async function renderLeaderboard() {
   if (window.f4gPenalize) lbUsers = window.f4gPenalize(lbUsers, lbMode);
  const container = document.getElementById("leaderboardList");
  if (!container) return;
  container.innerHTML = `<div class="lb-loading">Loading rankings... </div>`;
  if (lbMode === "chapter") {
    const p = partnerRecord();
    if (!p) {
      container.innerHTML = `<div class="lb-loading">Enter your chapter's code on your Profile to see this.</div>`;
      return;
    }
    try {
      const q = query(collection(db, "leaderboard"), where("partnerId", "==", p.id));
      const snap = await getDocs(q);
      let users = [];
      snap.forEach(d => users.push({ id: d.id, ...d.data() }));
      lbUsers = users.filter(u => !u.hidden).sort((a, b) => (b.xp || 0) - (a.xp || 0));
      lbPage = 0;
      renderLeaderboardPage();
    } catch (e) {
      container.innerHTML = `<div class="lb-loading">Couldn't load your chapter's rankings — check Firestore rules.</div>`;
      console.error(e);
    }
    return;
  }
  try {
    const field = lbMode === "lessons" ? "lessons" : lbMode;
    const q = query(collection(db, "leaderboard"), orderBy(field, "desc"));
    const snap = await getDocs(q);
    let users = [];
    snap.forEach(d => users.push({ id: d.id, ...d.data() }));

    lbUsers = users.filter(u => !u.hidden);
    lbPage = 0;
    renderLeaderboardPage();
  } catch (e) {
    container.innerHTML = `<div class="lb-loading">Couldn't load rankings — check Firestore rules.</div>`;
    console.error(e);
  }
}

/* =========================================================================
   FARM4GLASS — LEADERBOARD: TOP 10 + YOUR RANK
   -------------------------------------------------------------------------
   Shows the top 10 only. Below that, where you actually sit:

     - inside the top 10  -> a one-line note, since your row is already
                             highlighted up there
     - outside it         -> your full row with your real rank
     - not on the board   -> a short explanation instead of silence
   ========================================================================= */

const LB_TOP_COUNT = 10;

// One row. rank is zero-based, so rank 0 is first place.
function lbRowHtml(u, rank) {
  const isYou = u.id === currentUser?.uid;
  const rankClass = rank === 0 ? "gold" : rank === 1 ? "silver" : rank === 2 ? "bronze" : "";
  const val = lbMode === "xp" ? (u.xp || 0)
            : lbMode === "streak" ? (u.streak || 0)
            : (u.lessons ?? u.completedLessons?.length ?? 0);
  const unit = lbMode === "xp" ? "XP" : lbMode === "streak" ? "days" : "lessons";
  const animal = getAnimalForXP(u.xp || 0);
  const rankContent = rank === 0 ? icon("trophy")
                    : rank === 1 ? icon("medal")
                    : rank === 2 ? icon("award")
                    : `#${rank + 1}`;

  return `
    <div class="lb-row${isYou ? " you" : ""}">
      <div class="lb-rank ${rankClass}">${rankContent}</div>
      <div class="lb-avatar">${esc(animal.name)}</div>
      <div class="lb-info">
        <div class="lb-name">${esc(u.displayName || "DECA Student")}${isYou ? " (You)" : ""}</div>
        <div class="lb-chapter">${esc(u.chapter || "No chapter set")} · ${esc(animal.name)}</div>
      </div>
      <div>
        <div class="lb-val">${Number(val).toLocaleString()}</div>
        <div class="lb-unit">${unit}</div>
      </div>
    </div>
  `;
}

function renderLeaderboardPage() {
  const container = document.getElementById("leaderboardList");
  if (!container) return;

  if (lbUsers.length === 0) {
    container.innerHTML = '<div class="lb-loading">No data yet. Be the first!</div>';
    return;
  }

  const topHtml = lbUsers.slice(0, LB_TOP_COUNT).map((u, i) => lbRowHtml(u, i)).join("");

  const myIndex = lbUsers.findIndex(u => u.id === currentUser?.uid);
  const total = lbUsers.length;
  let yourRankHtml = "";

  if (myIndex === -1) {
    // Hidden from the leaderboard, or filtered out of this board entirely.
    yourRankHtml = `
      <div class="lb-your-rank">
        <div class="lb-your-rank-label">Your rank</div>
        <div class="lb-your-rank-empty">
          You're not on this board yet${lbMode === "chapter" ? " — enter your chapter's code on your Profile" : ""}.
        </div>
      </div>`;
  } else if (myIndex < LB_TOP_COUNT) {
    yourRankHtml = `
      <div class="lb-your-rank">
        <div class="lb-your-rank-label">Your rank</div>
        <div class="lb-your-rank-inline">
          You're <strong>#${myIndex + 1}</strong> of ${total.toLocaleString()} — you're up there.
        </div>
      </div>`;
  } else {
    yourRankHtml = `
      <div class="lb-your-rank">
        <div class="lb-your-rank-label">Your rank · #${myIndex + 1} of ${total.toLocaleString()}</div>
        ${lbRowHtml(lbUsers[myIndex], myIndex)}
      </div>`;
  }

  container.innerHTML = `
    <div class="lb-top-label">Top ${Math.min(LB_TOP_COUNT, total)}</div>
    ${topHtml}
    ${yourRankHtml}
  `;
}
// ========================= PERFORMANCE ANALYTICS =========================
function renderAnalytics() {
  const container = document.getElementById("analyticsContent");
  if (!container || !userData) return;

  const quizScores = userData.quizScores || {};
  const scoreEntries = Object.entries(quizScores);
  const avgScore = scoreEntries.length
    ? Math.round(scoreEntries.reduce((s, [, v]) => s + v, 0) / scoreEntries.length)
    : null;

  const courseRows = courses.map(course => {
    const completed = (userData.completedLessons || []).filter(id => course.lessons.some(l => l.id === id)).length;
    const pct = course.lessons.length ? Math.round((completed / course.lessons.length) * 100) : 0;
    const quizUnits = course.lessons.filter(l => l.type === "quiz" && quizScores[l.id] != null);
    return { course, pct, completed, quizUnits };
  }).filter(r => r.completed > 0 || r.quizUnits.length > 0);

  const log = userData.activityLog || [];
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    const xpThatDay = log.filter(e => e.date === d).reduce((s, e) => s + (e.xp || 0), 0);
    days.push({ date: d, xp: xpThatDay });
  }
  const maxXp = Math.max(1, ...days.map(d => d.xp));

  const recommendations = buildRecommendations(courseRows, quizScores, log);

  container.innerHTML = `
    <div class="analytics-grid">
      <div class="stat-card"><div class="stat-value">${userData.xp}</div><div class="stat-label">Total XP</div></div>
      <div class="stat-card"><div class="stat-value">${(userData.completedLessons || []).length}</div><div class="stat-label">Lessons Done</div></div>
      <div class="stat-card"><div class="stat-value">${avgScore != null ? avgScore + "%" : "—"}</div><div class="stat-label">Avg Quiz Score</div></div>
      <div class="stat-card"><div class="stat-value">${userData.streak}</div><div class="stat-label">Day Streak</div></div>
    </div>

    <div class="widget" style="margin-bottom:24px;">
      <div class="widget-header"><span>XP — Last 7 Days</span></div>
      <div class="analytics-xp-chart">
        ${days.map(d => `
          <div class="analytics-xp-bar-wrap">
            <div class="analytics-xp-bar" style="height:${Math.max(4, (d.xp / maxXp) * 80)}px;" title="${d.xp} XP"></div>
            <div class="analytics-xp-label">${new Date(d.date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" })}</div>
          </div>
        `).join("")}
      </div>
    </div>

    <h2 class="section-title">Recommended Next Steps</h2>
    ${recommendations.map(r => `
      <div class="rec-card">
        ${icon(r.icon)}
        <div>
          <div class="rec-card-title">${r.title}</div>
          <div class="rec-card-desc">${r.desc}</div>
          ${r.action ? `<button class="admin-btn-sm" style="margin-top:10px;" onclick="${r.action.call}">${r.action.label} →</button>` : ""}
        </div>
      </div>
    `).join("") || `<div class="admin-empty-state">Complete a few lessons to unlock personalized recommendations.</div>`}

    <h2 class="section-title" style="margin-top:28px;">Course Breakdown</h2>
    ${courseRows.map(r => `
      <div class="analytics-course-row">
        <div class="analytics-course-head">
          <span>${r.course.title}</span>
          <span>${r.pct}% complete</span>
        </div>
        <div class="pasture-bar-outer"><div class="pasture-bar-inner" style="width:${r.pct}%;background:${r.course.color};"></div></div>
        ${r.quizUnits.length ? `
          <div class="analytics-unit-list">
            ${r.quizUnits.map(l => {
              const score = quizScores[l.id];
              const cls = score >= 80 ? "good" : score >= 60 ? "mid" : "low";
              return `<div class="analytics-unit-row">${stripUnitSuffix(l.title)}<span class="analytics-score-pill ${cls}">${score}%</span></div>`;
            }).join("")}
          </div>
        ` : ""}
      </div>
    `).join("") || `<div class="admin-empty-state">No course activity yet — head to Courses to get started.</div>`}
  `;
}

// Each recommendation carries an `action`: the button label plus the call that
// takes the student straight there. Only IDs go inside the onclick — course and
// lesson titles can contain apostrophes and would break the attribute.
function buildRecommendations(courseRows, quizScores, log) {
  const recs = [];

  const weakUnits = [];
  courseRows.forEach(r => r.quizUnits.forEach(l => {
    if (quizScores[l.id] < 60) weakUnits.push({ course: r.course, lesson: l, score: quizScores[l.id] });
  }));
  weakUnits.sort((a, b) => a.score - b.score).slice(0, 3).forEach(w => {
    recs.push({
      icon: "target",
      title: `Retake "${stripUnitSuffix(w.lesson.title)}"`,
      desc: `You scored ${w.score}% on this unit's practice questions in ${w.course.title} — a quick retake could meaningfully boost your average.`,
      action: {
        label: "Retake Questions",
        call: `openLesson('${w.course.id}', '${w.lesson.id}')`
      }
    });
  });

  const recentLessonIds = new Set(log.slice(-15).map(e => e.lessonId));
  courseRows.forEach(r => {
    if (r.pct > 0 && r.pct < 100) {
      const touchedRecently = r.course.lessons.some(l => recentLessonIds.has(l.id));
      if (!touchedRecently) {
        recs.push({
          icon: "bulb",
          title: `Pick back up on ${r.course.title}`,
          desc: `You're ${r.pct}% through this course but haven't touched it recently — even one more unit keeps your progress moving.`,
          action: {
            label: "Continue Course",
            call: `openCourse('${r.course.id}')`
          }
        });
      }
    }
  });

  if (!userData.streak) {
    recs.push({
      icon: "flame",
      title: "Start a study streak today",
      desc: "Complete just one lesson today to start building a streak — consistency compounds fast.",
      action: { label: "Browse Courses", call: `showTab('courses')` }
    });
  }

  const untouched = courseRows.length ? courses.filter(c => c.lessons.length > 0 && !courseRows.some(r => r.course.id === c.id)) : courses.filter(c => c.lessons.length > 0);
  if (untouched.length && recs.length < 4) {
    const next = untouched[0];
    recs.push({
      icon: "book",
      title: `Try ${next.title}`,
      desc: "You haven't started this course yet — it's a good candidate for your next study session.",
      action: {
        label: `Start ${next.title}`,
        call: `openCourse('${next.id}')`
      }
    });
  }

  return recs.slice(0, 5);
}

// ========================= KPI VISUALS =========================
// Each performance indicator gets a banner keyed to its instructional area, so
// the detail pane opens on something visual instead of a wall of text. Same
// stroke-SVG language as the rest of the site — no emoji, no photos to host.
const KPI_ART = {
  promotion: { color: "#f59e0b", label: "Promotion", svg: `<path d="M3 11v4a1 1 0 0 0 1 1h3l7 4V6l-7 4H4a1 1 0 0 0-1 1z"/><path d="M18 8a5 5 0 0 1 0 8"/><path d="M21 5a9 9 0 0 1 0 14"/>` },
  distribution: { color: "#167db5", label: "Channel Management", svg: `<rect x="1" y="7" width="13" height="10" rx="1.5"/><path d="M14 10h4l3 3.5V17h-7z"/><circle cx="6" cy="18.5" r="2"/><circle cx="17" cy="18.5" r="2"/>` },
  selling: { color: "#059669", label: "Selling", svg: `<path d="M3 12l4-4 3 3 5-5"/><path d="M20 4h-5M20 4v5"/><path d="M3 20h18"/><path d="M7 20v-4M12 20v-7M17 20v-10"/>` },
  pricing: { color: "#38bdf8", label: "Pricing", svg: `<path d="M20.6 12.6 12 4H4v8l8.6 8.6a2 2 0 0 0 2.8 0l5.2-5.2a2 2 0 0 0 0-2.8z"/><circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none"/>` },
  product: { color: "#8b5cf6", label: "Product/Service Management", svg: `<path d="M12 2 3 7v10l9 5 9-5V7z"/><path d="m3 7 9 5 9-5M12 12v10"/>` },
  research: { color: "#167db5", label: "Marketing-Information Management", svg: `<circle cx="10.5" cy="10.5" r="6.5"/><path d="m21 21-5.5-5.5"/><path d="M8 12v-2M10.5 12V8M13 12v-3"/>` },
  finance: { color: "#059669", label: "Finance", svg: `<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>` },
  law: { color: "#1e3a5f", label: "Business Law", svg: `<path d="M12 3v18M7 21h10"/><path d="M3 8h18M6 8l-3 6h6zM18 8l-3 6h6z"/>` },
  communication: { color: "#38bdf8", label: "Communication Skills", svg: `<path d="M14 3H4a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h2v4l4-4h4a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1z"/><path d="M18 8h2a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-1v3l-3-3"/>` },
  customer: { color: "#f59e0b", label: "Customer Relations", svg: `<path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M19.5 6.5a1.8 1.8 0 0 0-2.5 0 1.8 1.8 0 0 0-2.5 0c-.7.7-.7 1.9 0 2.6l2.5 2.4 2.5-2.4c.7-.7.7-1.9 0-2.6z"/>` },
  economics: { color: "#167db5", label: "Economics", svg: `<path d="M3 20h18"/><path d="m4 15 5-5 4 3 6-7"/><path d="M19 6h-4M19 6v4"/>` },
  growth: { color: "#8b5cf6", label: "Professional Development", svg: `<path d="M4 21V10h4v11M10 21V6h4v15M16 21V13h4v8"/><path d="M3 21h18"/>` },
  entrepreneurship: { color: "#f59e0b", label: "Entrepreneurship", svg: `<path d="M12 2c3.5 3 5 6.5 5 10a5 5 0 0 1-10 0c0-3.5 1.5-7 5-10z"/><path d="M9 17c-1.5 1.5-2 3.5-2 5 1.5 0 3.5-.5 5-2 1.5 1.5 3.5 2 5 2 0-1.5-.5-3.5-2-5"/>` },
  people: { color: "#059669", label: "Human Resources", svg: `<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/><path d="M18 8v6M15 11h6"/>` },
  operations: { color: "#1e3a5f", label: "Operations", svg: `<circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>` },
  strategy: { color: "#8b5cf6", label: "Strategic Management", svg: `<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>` },
  info: { color: "#38bdf8", label: "Information Management", svg: `<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>` },
  default: { color: "#167db5", label: "Performance Indicator", svg: `<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h6"/>` }
};

// Checked in order — first match wins, so put the specific ones first.
const KPI_ART_KEYWORDS = [
  [/promotion|advertis|public relations|sales promotion/i, "promotion"],
  [/channel|distribut|supply chain|logistic/i, "distribution"],
  [/\bselling\b|\bsales\b|professional selling/i, "selling"],
  [/pricing|price/i, "pricing"],
  [/product\/service|product management|branding/i, "product"],
  [/marketing-information|market research|marketing research/i, "research"],
  [/financial analysis|accounting|insurance|credit|investment|financial/i, "finance"],
  [/business law|legal|ethic|risk management/i, "law"],
  [/communicat/i, "communication"],
  [/customer relation/i, "customer"],
  [/econom/i, "economics"],
  [/emotional intelligence|professional development|career/i, "growth"],
  [/entrepreneur/i, "entrepreneurship"],
  [/human resource|staffing|talent/i, "people"],
  [/operation|quality management|safety|project management/i, "operations"],
  [/strategic management|market planning|selling strategy/i, "strategy"],
  [/information management|knowledge management|technology/i, "info"]
];

function kpiArtFor(k) {
  const haystack = `${k.area || ""} ${k.element || ""} ${k.standard || ""} ${k.cluster || ""} ${k.title || ""}`;
  for (const [re, key] of KPI_ART_KEYWORDS) {
    if (re.test(haystack)) return KPI_ART[key];
  }
  return KPI_ART.default;
}

// ========================= KPI DATABASE =========================
// Cluster filter buttons, built from whatever clusters the loaded data actually
// contains. A cluster string can be compound ("Marketing · Channel Management ·
// Tier 2"), so the filter keys off the first segment only.
function kpiPrimaryCluster(k) {
  return String(k.cluster || "").split("·")[0].split("/")[0].trim() || "Other";
}

function kpiCategories() {
  const found = [...new Set(kpis.map(kpiPrimaryCluster))].filter(Boolean).sort();
  return ["All KPIs", ...found];
}

window.filterKPIsByCategory = function(cat) {
  kpiActiveCategory = cat;
  selectedKPIId = null; // renderKPIList picks the first PI in the new filter
  renderKPIList();
  document.querySelector("#kpi .kpi-list")?.scrollTo({ top: 0 });
};

function renderKPIList() {
  const container = document.getElementById("kpiContent");
  if (!container) return;

  if (!kpisLoaded) {
    container.innerHTML = `<div class="admin-empty-state">Loading KPI database...</div>`;
    return;
  }

  const q = document.getElementById("kpiSearch")?.value.toLowerCase() || "";
  const bookmarked = userData?.bookmarkedKPIs || [];

  const cats = kpiCategories();
  if (!cats.includes(kpiActiveCategory)) kpiActiveCategory = "All KPIs";

  const filtersHtml = cats.map(cat => `
    <button class="cat-btn ${cat === kpiActiveCategory ? "active" : ""}" onclick="filterKPIsByCategory('${cat.replace(/'/g, "\\'")}')">
      ${cat === "All KPIs" ? cat : `${cat} KPIs`}
    </button>
  `).join("");

  const matches = kpis.filter(k => {
    const inCat = kpiActiveCategory === "All KPIs" || kpiPrimaryCluster(k) === kpiActiveCategory;
    const inSearch = `${k.title} ${k.cluster} ${k.code || ""} ${k.area || ""} ${k.tierShort || ""} ${k.levelName || ""}`
      .toLowerCase().includes(q);
    return inCat && inSearch;
  });

  // Instructional area first, then PI code, then title — so Channel Management
  // sits together, Pricing sits together, and so on.
  matches.sort((a, b) =>
    String(a.area || "").localeCompare(String(b.area || "")) ||
    String(a.code || "").localeCompare(String(b.code || "")) ||
    String(a.title || "").localeCompare(String(b.title || ""))
  );

  // 892 indicators is a lot of DOM for a school laptop — show a slice and let
  // search narrow it. Raise KPI_LIST_LIMIT to render more at once.
  const KPI_LIST_LIMIT = 250;
  const filtered = matches.slice(0, KPI_LIST_LIMIT);

  if (!selectedKPIId && filtered.length) selectedKPIId = filtered[0].id;

  const listHtml = filtered.map(k => `
    <button class="kpi-list-item ${k.id === selectedKPIId ? "active" : ""}" onclick="selectKPI('${k.id}')">
      ${k.title}
      <span class="kpi-cluster-tag">${k.cluster}</span>
      ${bookmarked.includes(k.id) ? `<span class="kpi-bookmark-dot">${icon("bookmarkFilled")}</span>` : ""}
    </button>
  `).join("") || `<div class="admin-empty-state">No matching performance indicators.</div>`;

  const moreHtml = matches.length > filtered.length
    ? `<div class="admin-empty-state">Showing ${filtered.length} of ${matches.length} — keep typing to narrow it down.</div>`
    : "";

  const selected = filtered.find(k => k.id === selectedKPIId) || filtered[0];

  container.innerHTML = `
    <div class="category-filters">${filtersHtml}</div>
    <div class="kpi-layout">
      <div class="kpi-list">${listHtml}${moreHtml}</div>
      <div class="kpi-detail" id="kpiDetail">${selected ? renderKPIDetailHtml(selected) : `<div class="admin-empty-state">Select a performance indicator.</div>`}</div>
    </div>
  `;
}

function renderKPIDetailHtml(k) {
  const isBookmarked = (userData?.bookmarkedKPIs || []).includes(k.id);
  const art = kpiArtFor(k);
  const section = (label, body) =>
    body ? `<div class="kpi-section"><h4>${label}</h4><p>${body}</p></div>` : "";

  const meta = [
    k.code,
    k.levelName ? `${k.levelName} (${k.level})` : "",
    k.tierShort
  ].filter(Boolean).join(" · ");

  const studyHtml = [
    section("Explanation", k.explanation),
    section("Real-World Example", k.example),
    section("Judge Expectations", k.judgeExpectations),
    section("Common Mistakes", k.commonMistakes),
    section("Sample Answer", k.sampleAnswer)
  ].join("");

  const bannerHtml = `
    <div style="display:flex;align-items:center;gap:18px;padding:22px 24px;margin-bottom:20px;border-radius:14px;
                background:linear-gradient(135deg, ${art.color}1f 0%, ${art.color}08 100%);
                border:1px solid ${art.color}33;">
      <div style="flex:0 0 auto;width:56px;height:56px;display:flex;align-items:center;justify-content:center;
                  border-radius:12px;background:${art.color}22;color:${art.color};">
        <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor"
             stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${art.svg}</svg>
      </div>
      <div style="min-width:0;">
        <div style="font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${art.color};">
          ${k.area || art.label}
        </div>
        ${meta ? `<div style="font-size:13px;color:var(--muted);margin-top:4px;">${meta}</div>` : ""}
      </div>
    </div>
  `;

  return `
    <div class="kpi-detail-head">
      <span class="kpi-cluster-tag">${k.cluster}</span>
      <button class="bookmark-btn ${isBookmarked ? "active" : ""}" onclick="toggleKPIBookmark('${k.id}')" title="${isBookmarked ? "Remove bookmark" : "Bookmark this PI"}">${icon(isBookmarked ? "bookmarkFilled" : "bookmark")}</button>
    </div>
    ${bannerHtml}
    <h2>${k.title}</h2>
    ${section("Instructional Area", k.standard ? `${k.area} — ${k.standard}` : k.area)}
    ${section("Performance Element", k.element)}
    ${(k.appearsIn && k.appearsIn.length > 1) ? section("Also Tested In", k.appearsIn.join(" · ")) : ""}
    ${studyHtml || `<div class="kpi-section"><h4>Study Notes</h4><p>No study notes for this indicator yet. Add an explanation, real-world example, judge expectations, common mistakes, and a sample answer from the Admin tab.</p></div>`}
  `;
}

window.filterKPIs = function() {
  renderKPIList();
};

window.selectKPI = function(id) {
  selectedKPIId = id;
  renderKPIList();
};

// ========================= PROFILE =========================
function renderProfile() {
  if (!userData || !currentUser) return;

  const avatarEl = document.getElementById("profileAvatar");
  if (avatarEl) {
    const photo = safeUrl(currentUser.photoURL);
    if (photo) {
      avatarEl.innerHTML = `<img src="${esc(photo)}" alt="avatar">`;
    } else {
      avatarEl.textContent = (userData.displayName || "U")[0].toUpperCase();
    }
  }

  document.getElementById("profileName").textContent = userData.displayName || "DECA Student";
  document.getElementById("profileEmail").textContent = userData.email || "";
  const animal = getAnimalForXP(userData.xp);
  document.getElementById("profileLevel").textContent = `${animal.name} · ${userData.xp} XP`;

  f4gCountUp(document.getElementById("pStatXP"), userData.xp);
  f4gCountUp(document.getElementById("pStatStreak"), userData.streak, 600);
  f4gCountUp(document.getElementById("pStatLessons"), (userData.completedLessons || []).length, 600);
  f4gCountUp(document.getElementById("pStatBadges"), (userData.earnedBadges || []).length, 600);

  const p = partnerRecord();
  const statusEl = document.getElementById("partnerStatus");
  if (statusEl) statusEl.textContent = p ? `Linked to ${p.name}` : "Not linked yet.";

  const nameInput = document.getElementById("editDisplayName");
  const chapterInput = document.getElementById("editChapter");
  const assocInput = document.getElementById("editAssociation");
  nameInput.value = userData.displayName || "";
  chapterInput.value = userData.chapter || "";
  assocInput.value = userData.association || "";
  nameInput.maxLength = MAX_DISPLAY_NAME;
  chapterInput.maxLength = MAX_CHAPTER;
  assocInput.maxLength = MAX_ASSOCIATION;

  const rpSel = document.getElementById("editRoleplayEvent");
  const wrSel = document.getElementById("editWrittenEvent");
  const clSel = document.getElementById("editClusterExam");
  if (rpSel) rpSel.innerHTML = eventOptionsHtml(DECA_ROLEPLAY_EVENTS, userData.roleplayEvent || "", "Not competing in one");
  if (wrSel) wrSel.innerHTML = eventOptionsHtml(DECA_WRITTEN_EVENTS, userData.writtenEvent || "", "Not competing in one");
  if (clSel) clSel.innerHTML = eventOptionsHtml(DECA_CLUSTER_EXAMS, userData.clusterExam || "", "Not sure yet");

  const eventsEl = document.getElementById("profileEvents");
  if (eventsEl) {
    const picked = [
      userData.roleplayEvent && { label: "Roleplay", value: userData.roleplayEvent, iconName: "users" },
      userData.writtenEvent && { label: "Written", value: userData.writtenEvent, iconName: "clipboard" },
      userData.clusterExam && { label: "Cluster exam", value: userData.clusterExam, iconName: "book" }
    ].filter(Boolean);

    eventsEl.innerHTML = picked.length
      ? picked.map(p => `<span class="profile-event-chip" title="${esc(p.label)}">${icon(p.iconName)}${esc(p.value)}</span>`).join("")
      : `<span class="profile-event-empty">Set your events below so we can tailor your prep.</span>`;
  }

  renderProfileCertificates();
  renderProfileBookmarks();

  const badgeContainer = document.getElementById("profileBadges");
  if (badgeContainer) {
    badgeContainer.innerHTML = "";
    const earned = userData.earnedBadges || [];
    BADGES.forEach(badge => {
      const has = earned.includes(badge.id);
      const div = document.createElement("div");
      div.className = "badge-item-large";
      div.innerHTML = `
        <div class="badge-icon-lg ${has ? "unlocked" : "locked"}">${icon(badge.icon)}</div>
        <div class="badge-name-lg">${badge.name}</div>
      `;
      div.title = badge.desc;
      badgeContainer.appendChild(div);
    });
  }

  const cl = document.getElementById("completedLessonsList");
  if (cl) {
    cl.innerHTML = "";
    const completedIds = userData.completedLessons || [];
    if (completedIds.length === 0) {
      cl.innerHTML = '<div style="color:var(--muted);font-size:14px;">No lessons completed yet. Start learning!</div>';
    } else {
      completedIds.forEach(id => {
        const course = courses.find(c => c.lessons.some(l => l.id === id));
        const lesson = course?.lessons.find(l => l.id === id);
        if (!lesson) return;
        const div = document.createElement("div");
        div.className = "completed-item";
        div.innerHTML = `<span></span><span>${lesson.title}</span><span style="color:var(--muted);font-size:12px;margin-left:auto;">${course?.title}</span>`;
        cl.appendChild(div);
      });
    }
  }
}

window.saveProfile = async function() {
  if (!currentUser) return;
  const name = document.getElementById("editDisplayName").value.trim();
  const chapter = document.getElementById("editChapter").value.trim();
  const association = document.getElementById("editAssociation").value.trim();
  const roleplayEvent = document.getElementById("editRoleplayEvent")?.value || "";
  const writtenEvent = document.getElementById("editWrittenEvent")?.value || "";
  const clusterExam = document.getElementById("editClusterExam")?.value || "";
  if (!name) return alert("Display name can't be empty!");
  if (name.length > MAX_DISPLAY_NAME) return alert(`Keep your display name to ${MAX_DISPLAY_NAME} characters or fewer.`);
  if (chapter.length > MAX_CHAPTER) return alert(`Keep your chapter name to ${MAX_CHAPTER} characters or fewer.`);
  if (association.length > MAX_ASSOCIATION) return alert(`Keep your association to ${MAX_ASSOCIATION} characters or fewer.`);
  if (ANGLE_BRACKETS.test(name) || ANGLE_BRACKETS.test(chapter) || ANGLE_BRACKETS.test(association)) {
    return alert("Names can't contain < or > characters.");
  }

  try {
    await updateDoc(doc(db, "users", currentUser.uid), {
      displayName: name, chapter, association, roleplayEvent, writtenEvent, clusterExam
    });
    userData.displayName = name;
    userData.chapter = chapter;
    userData.association = association;
    userData.roleplayEvent = roleplayEvent;
    userData.writtenEvent = writtenEvent;
    userData.clusterExam = clusterExam;
    syncLeaderboard();

    renderSidebar();
    renderDashboard();
    renderProfile();
    alert("Profile saved!");
  } catch (e) {
    console.error("Failed to save profile:", e);
    alert("Couldn't save your profile — check the console for details.");
  }
};

function populateAssociationsDatalist() {
  const list = document.getElementById("associationList");
  if (!list) return;
  list.innerHTML = DECA_ASSOCIATIONS.map(a => `<option value="${a}"></option>`).join("");
}

// ========================= TABS =========================
window.showTab = function(tabName) {
  if (tabName === "admin" && !isAdmin(currentUser)) return;
  if (tabName !== "lessonView") { activityFlush(); trackerStop(); }
  if (tabName === "advisor" && !isAdvisor(currentUser)) return;

  document.querySelectorAll(".tab-content").forEach(el => {
    el.classList.remove("active");
    el.classList.add("hidden");
  });
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));

  const el = document.getElementById(tabName);
  if (el) {
    el.classList.add("active");
    el.classList.remove("hidden");
  }

  const navBtn = document.getElementById(`nav-${tabName}`);
  if (navBtn) navBtn.classList.add("active");

  if (tabName === "leaderboard") renderLeaderboard();
  if (tabName === "profile") renderProfile();
  if (tabName === "courses") renderCourseGrid();
  if (tabName === "planner") renderPlannerForm();
  if (tabName === "roleplays") renderRoleplaysTab();
  if (tabName === "practiceExams") renderPracticeExamsTab();
  if (tabName === "analytics") renderAnalytics();
  if (tabName === "kpi") renderKPIList();
  if (tabName === "calendar") renderCalendarList();
  if (tabName === "blog") renderBlogList();
  if (tabName === "prepared") renderPreparedEventTab();
  if (tabName === "admin") renderAdminPanel();
  if (tabName === "advisor") renderAdvisorDashboard();

  document.getElementById("sidebar")?.classList.remove("open");
};

// ========================= MOBILE SIDEBAR =========================
window.toggleSidebar = function() {
  document.getElementById("sidebar")?.classList.toggle("open");
};

// ========================= XP TOAST =========================
function showXPToast(xp) {
  const toast = document.getElementById("xpToast");
  if (!toast) return;
  toast.textContent = `+${xp} XP`;
  toast.classList.remove("hidden");
  f4gBurstFrom(toast, xp >= 40 ? 26 : 16);
  setTimeout(() => toast.classList.add("hidden"), 2500);
}

// ========================= LEVEL UP MODAL =========================
function showLevelUpModal(animal) {
  document.getElementById("modalEmoji").innerHTML = icon("zap");
  document.getElementById("modalAnimal").textContent = animal.name;
  document.getElementById("modalMsg").textContent = `You evolved into a ${animal.name}! Keep studying to evolve again!`;
  document.getElementById("levelUpModal").classList.remove("hidden");
  f4gBurst(window.innerWidth / 2, window.innerHeight / 2, 44, 240);
  setTimeout(() => f4gBurst(window.innerWidth / 2, window.innerHeight / 2, 30, 200), 260);
}

window.closeModal = function(id) {
  document.getElementById(id)?.classList.add("hidden");
};

// ========================================================================
// ========================= ADMIN PANEL =================================
// ========================================================================
// Everything below is only reachable by emails in ADMIN_EMAILS.

function renderAdminPanel() {
  const container = document.getElementById("adminContent");
  if (!container || !isAdmin(currentUser)) return;

  const subtabsHtml = `
    <div class="admin-subtabs">
      <button class="admin-subtab-btn ${adminActiveSubTab === "partners" ? "active" : ""}" onclick="adminSwitchSubTab('partners')">Partners</button>
      <button class="admin-subtab-btn ${adminActiveSubTab === "courses" ? "active" : ""}" onclick="adminSwitchSubTab('courses')">Courses</button>
      <button class="admin-subtab-btn ${adminActiveSubTab === "kpi" ? "active" : ""}" onclick="adminSwitchSubTab('kpi')">KPI Database</button>
      <button class="admin-subtab-btn ${adminActiveSubTab === "members" ? "active" : ""}" onclick="adminSwitchSubTab('members')">Members</button>
      <button id="adminReviewTabBtn" class="admin-subtab-btn ${adminActiveSubTab === "review" ? "active" : ""}" onclick="adminSwitchSubTab('review')">Review${adminPendingCount ? ` (${adminPendingCount})` : ""}</button>
      <button class="admin-subtab-btn ${adminActiveSubTab === "calendar" ? "active" : ""}" onclick="adminSwitchSubTab('calendar')">Calendar</button>
      <button class="admin-subtab-btn ${adminActiveSubTab === "roleplays" ? "active" : ""}" onclick="adminSwitchSubTab('roleplays')">Roleplays</button>
      <button class="admin-subtab-btn ${adminActiveSubTab === "blog" ? "active" : ""}" onclick="adminSwitchSubTab('blog')">Blog</button>
      <button class="admin-subtab-btn ${adminActiveSubTab === "rubrics" ? "active" : ""}" onclick="adminSwitchSubTab('rubrics')">Rubrics</button>
      <button class="admin-subtab-btn ${adminActiveSubTab === "speakers" ? "active" : ""}" onclick="adminSwitchSubTab('speakers')">Guest Speakers</button>
    </div>
    <div id="adminSubtabBody"></div>
  `;
  container.innerHTML = subtabsHtml;

  if (adminActiveSubTab === "partners") renderAdminPartnersSection();
  else if (adminActiveSubTab === "kpi") renderAdminKPISection();
  else if (adminActiveSubTab === "members") renderAdminMembersSection();
  else if (adminActiveSubTab === "review") renderAdminReviewSection();
  else if (adminActiveSubTab === "calendar") renderAdminCalendarSection();
  else if (adminActiveSubTab === "roleplays") renderAdminRoleplaysSection();
  else if (adminActiveSubTab === "blog") renderAdminBlogSection();
  else if (adminActiveSubTab === "rubrics") renderAdminRubricsSection();
  else if (adminActiveSubTab === "speakers") renderAdminGuestSpeakersSection();
  else renderAdminCoursesSection();
}

// The editor itself lives further down this file, so this just hands off to it.
function renderAdminGuestSpeakersSection() {
  const body = document.getElementById("adminSubtabBody");
  if (!body) return;
  if (typeof window.renderGuestSpeakerAdmin === "function") {
    window.renderGuestSpeakerAdmin();
  } else {
    body.innerHTML = `<div class="admin-empty-state">The guest speaker editor didn't load.</div>`;
  }
}

window.adminSwitchSubTab = function(tab) {
  adminActiveSubTab = tab;
  renderAdminPanel();
};

function renderAdminCoursesSection() {
  const body = document.getElementById("adminSubtabBody");
  if (!body) return;

  if (!coursesLoaded) {
    body.innerHTML = `<div class="admin-empty-state">Loading courses...</div>`;
    return;
  }

  if (!adminSelectedCourseId && courses.length) {
    adminSelectedCourseId = courses[0].id;
  }

  const courseListHtml = courses.map(c => {
    const n = buildUnits(c).length;
    return `
      <div class="admin-course-item ${c.hidden ? "is-hidden" : ""}">
        <button class="admin-course-btn ${c.id === adminSelectedCourseId ? "active" : ""}" onclick="adminSelectCourse('${c.id}')">
          ${c.title}${c.hidden ? `<span class="cc-hidden-tag">Hidden</span>` : ""}
          <span class="admin-course-sub">${n} ${n === 1 ? "unit" : "units"}</span>
        </button>
        <button class="admin-btn-sm ghost admin-course-vis" onclick="adminToggleCourseHidden('${c.id}')">
          ${c.hidden ? "Show" : "Hide"}
        </button>
      </div>
    `;
  }).join("");

  body.innerHTML = `
    <div class="admin-seed-banner">
      <div>Courses load from the database. If this is the first time setting this up, import <code>courses.json</code> into the database once.</div>
      <button class="admin-btn-sm" onclick="adminSeedCourses()">Import courses.json</button>
    </div>
    <div class="admin-layout">
      <div class="admin-course-list">${courseListHtml}</div>
      <div class="admin-panel-body" id="adminCourseEditor"></div>
    </div>
  `;

  renderAdminCourseEditor();
}

window.adminSelectCourse = function(id) {
  adminSelectedCourseId = id;
  renderAdminCoursesSection();
};

// Hiding writes one field and touches nothing else — the course, its units,
// and anyone's progress in it are all left alone. Unhide and everything is
// exactly where it was.
window.adminToggleCourseHidden = async function(id) {
  if (!isAdmin(currentUser)) return;
  const course = courses.find(c => c.id === id);
  if (!course) return;

  const nextHidden = !course.hidden;
  if (nextHidden && !confirm(`Hide "${course.title}" from students? Anyone part-way through it stops seeing it until you show it again.`)) return;

  try {
    await setDoc(doc(db, "courses", id), { hidden: nextHidden }, { merge: true });
    course.hidden = nextHidden;
    renderAdminCoursesSection();
    renderCourseGrid();
    renderFeaturedCourses();
    renderPlannerForm();
  } catch (e) {
    console.error("Couldn't change course visibility:", e);
    alert("Couldn't save that — check the console.");
  }
};

// ---- KPI Database admin management ----
let adminEditingKPIId = null;
let adminKpiQuery = "";

function adminKpiListHtml() {
  const filtered = kpis.filter(k =>
    `${k.title} ${k.cluster} ${k.code || ""}`.toLowerCase().includes(adminKpiQuery)
  );
  const shown = filtered.slice(0, 60);

  const blocks = shown.map(k => `
    <div class="admin-lesson-block">
      <div class="admin-lesson-head">
        <h4>${k.title}</h4>
        <div style="display:flex;gap:8px;">
          <button class="admin-btn-sm ghost" onclick="adminEditKPI('${k.id}')">Edit</button>
          <button class="admin-btn-sm danger" onclick="adminDeleteKPI('${k.id}')">${icon("trash")} Hide</button>
        </div>
      </div>
      <div style="font-size:12px;color:var(--muted);">${k.code ? k.code + " · " : ""}${k.cluster}</div>
    </div>
  `).join("");

  const more = filtered.length > shown.length
    ? `<div class="admin-empty-state">Showing ${shown.length} of ${filtered.length} — search to narrow it down.</div>`
    : "";

  return (blocks + more) || `<div class="admin-empty-state">No performance indicators match that search.</div>`;
}

window.adminFilterKPIs = function() {
  adminKpiQuery = (document.getElementById("adminKpiSearch")?.value || "").toLowerCase();
  const el = document.getElementById("adminKpiList");
  if (el) el.innerHTML = adminKpiListHtml();
};

function renderAdminKPISection() {
  const body = document.getElementById("adminSubtabBody");
  if (!body) return;

  const editing = adminEditingKPIId ? kpis.find(k => k.id === adminEditingKPIId) : null;

  body.innerHTML = `
    <div class="admin-seed-banner">
      <div>${kpis.length} performance indicators are loaded from <code>kpis.json</code>. Editing one here saves your version to the database and it overrides the file — the file itself stays untouched.</div>
    </div>
    <div class="admin-layout">
      <div>
        <div class="admin-kpi-form">
          <input type="text" id="adminKpiSearch" placeholder="Search PIs by title, code, or cluster..." value="${esc(adminKpiQuery)}" oninput="adminFilterKPIs()">
        </div>
        <div class="admin-course-list" id="adminKpiList">${adminKpiListHtml()}</div>
      </div>
      <div class="admin-panel-body">
        <h3 style="margin-bottom:16px;">${editing ? "Edit Performance Indicator" : "Add a New Performance Indicator"}</h3>
        <div class="admin-kpi-form">
          <input type="text" id="kpi-title" placeholder="PI title (e.g. Explain the nature of channels of distribution)" value="${editing ? editing.title.replace(/"/g, "&quot;") : ""}">
          <input type="text" id="kpi-cluster" placeholder="Cluster (e.g. Marketing · Channel Management · Tier 2 Marketing)" value="${editing ? editing.cluster.replace(/"/g, "&quot;") : ""}">
          <textarea id="kpi-explanation" rows="2" placeholder="Explanation">${editing ? (editing.explanation || "") : ""}</textarea>
          <textarea id="kpi-example" rows="2" placeholder="Real-world example">${editing ? (editing.example || "") : ""}</textarea>
          <textarea id="kpi-judge" rows="2" placeholder="Judge expectations">${editing ? (editing.judgeExpectations || "") : ""}</textarea>
          <textarea id="kpi-mistakes" rows="2" placeholder="Common mistakes">${editing ? (editing.commonMistakes || "") : ""}</textarea>
          <textarea id="kpi-sample" rows="3" placeholder="Sample answer">${editing ? (editing.sampleAnswer || "") : ""}</textarea>
          <div style="display:flex;gap:10px;">
            <button class="admin-btn-sm" onclick="adminSaveKPI()">${editing ? "Save Changes" : "Add Performance Indicator"}</button>
            ${editing ? `<button class="admin-btn-sm ghost" onclick="adminCancelEditKPI()">Cancel</button>` : ""}
          </div>
        </div>
      </div>
    </div>
  `;
}

window.adminEditKPI = function(id) {
  adminEditingKPIId = id;
  renderAdminKPISection();
};

window.adminCancelEditKPI = function() {
  adminEditingKPIId = null;
  renderAdminKPISection();
};

window.adminSaveKPI = async function() {
  const title = document.getElementById("kpi-title").value.trim();
  const cluster = document.getElementById("kpi-cluster").value.trim();
  const explanation = document.getElementById("kpi-explanation").value.trim();
  const example = document.getElementById("kpi-example").value.trim();
  const judgeExpectations = document.getElementById("kpi-judge").value.trim();
  const commonMistakes = document.getElementById("kpi-mistakes").value.trim();
  const sampleAnswer = document.getElementById("kpi-sample").value.trim();

  if (!title || !cluster) return alert("Please fill in at least the title and cluster.");

  const id = adminEditingKPIId || title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || `kpi-${Date.now()}`;
  const existing = kpis.find(k => k.id === id) || {};
  const kpiDoc = { ...existing, id, title, cluster, explanation, example, judgeExpectations, commonMistakes, sampleAnswer };
  delete kpiDoc.hidden;

  try {
    await setDoc(doc(db, "kpis", id), kpiDoc);
    const idx = kpis.findIndex(k => k.id === id);
    if (idx >= 0) kpis[idx] = kpiDoc; else kpis.push(kpiDoc);
    adminEditingKPIId = null;
    renderAdminKPISection();
    renderKPIList();
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
};

// "Delete" writes a hidden marker so the entry doesn't come back from kpis.json.
// To restore one, delete its document in the Firebase console.
window.adminDeleteKPI = async function(id) {
  if (!confirm("Hide this performance indicator from the KPI Database?")) return;
  try {
    await setDoc(doc(db, "kpis", id), { id, hidden: true });
    kpis = kpis.filter(k => k.id !== id);
    renderAdminKPISection();
    renderKPIList();
  } catch (e) {
    console.error(e);
    alert("Couldn't hide that PI — check the console.");
  }
};

// ========================= ADMIN: COURSE EDITOR (by unit) =========================
// One block per unit, with its three parts inside it: the video, the article
// PDF, and the practice questions. The article and the quiz are created the
// first time you save something into them, so a unit never carries an empty
// part that would show up as a dead tab for students.

function renderAdminCourseEditor() {
  const editor = document.getElementById("adminCourseEditor");
  if (!editor) return;
  const course = courses.find(c => c.id === adminSelectedCourseId);
  if (!course) {
    editor.innerHTML = `<div class="admin-empty-state">Select a course to edit.</div>`;
    return;
  }

  const units = buildUnits(course);

  const unitsHtml = units.map(unit => {
    const v = unit.video;
    const a = unit.article;
    const q = unit.quiz;

    const videoHtml = `
      <div class="admin-unit-part">
        <div class="admin-unit-part-label">${icon("play")} Video${v ? `<button class="admin-btn-sm ghost admin-soon-toggle" onclick="adminToggleComingSoon('${unit.key}','video')">${v.comingSoon ? "Make available" : "Coming soon"}</button>` : ""}</div>
        <div class="admin-field-row">
          <input type="text" id="v-title-${unit.key}" placeholder="Unit title (e.g. Unit 1: Business Law)" value="${(v ? v.title : unit.title).replace(/"/g, "&quot;")}">
          <input type="text" id="v-url-${unit.key}" placeholder="YouTube URL" value="${v ? esc(v.url || "") : ""}">
          <input type="number" id="v-xp-${unit.key}" placeholder="XP" style="max-width:90px;" value="${v ? v.xp : 25}">
          <button class="admin-btn-sm" onclick="adminSaveVideo('${unit.key}')">Save</button>
        </div>
      </div>
    `;

    const articleHtml = `
      <div class="admin-unit-part">
        <div class="admin-unit-part-label">${icon("file")} Article (PDF)${a ? `<button class="admin-btn-sm ghost admin-soon-toggle" onclick="adminToggleComingSoon('${unit.key}','article')">${a.comingSoon ? "Make available" : "Coming soon"}</button>` : ""}</div>
        <div class="admin-field-row">
          <input type="text" id="art-url-${unit.key}" placeholder="PDF URL (e.g. pdfs/unit-1-business-law.pdf)" value="${a ? esc(a.url || "") : ""}">
          <input type="number" id="art-xp-${unit.key}" placeholder="XP" style="max-width:90px;" value="${a ? a.xp : 15}">
          <button class="admin-btn-sm" onclick="adminSaveArticle('${unit.key}')">Save</button>
          ${a ? `<button class="admin-btn-sm danger" onclick="adminDeleteLesson('${a.id}')">${icon("trash")}</button>` : ""}
        </div>
        <div style="font-size:12px;color:var(--muted);">Upload the PDF to a <code>pdfs/</code> folder in the site and paste the path here. Leave blank and students see no Article tab for this unit.</div>
      </div>
    `;

    const questionsHtml = q
      ? ((q.questions || []).map((question, qi) => `
          <div class="admin-question-card">
            <strong>Q${qi + 1}:</strong> ${question.q}
            <div style="margin-top:6px;font-size:13px;color:var(--muted);">
              ${question.options.map((o, oi) => `${oi === question.answer ? "✓ " : "· "}${o}`).join("<br>")}
            </div>
            <button class="admin-btn-sm danger" style="margin-top:8px;" onclick="adminDeleteQuestion('${unit.key}', ${qi})">${icon("trash")} Remove question</button>
          </div>
        `).join("") || `<div style="color:var(--muted);font-size:13px;margin-bottom:10px;">No practice questions yet.</div>`)
      : `<div style="color:var(--muted);font-size:13px;margin-bottom:10px;">No practice quiz on this unit yet — adding a question below creates one.</div>`;

    const practiceHtml = `
      <div class="admin-unit-part">
        <div class="admin-unit-part-label">${icon("quiz")} Practice questions${q ? `<button class="admin-btn-sm ghost admin-soon-toggle" onclick="adminToggleComingSoon('${unit.key}','quiz')">${q.comingSoon ? "Make available" : "Coming soon"}</button>` : ""}</div>
        ${questionsHtml}
        <div class="admin-add-question-form">
          <textarea rows="2" placeholder="Question text" id="q-text-${unit.key}"></textarea>
          <div class="admin-option-inputs">
            <input type="text" placeholder="Option A" id="q-opt0-${unit.key}">
            <input type="text" placeholder="Option B" id="q-opt1-${unit.key}">
            <input type="text" placeholder="Option C" id="q-opt2-${unit.key}">
            <input type="text" placeholder="Option D" id="q-opt3-${unit.key}">
          </div>
          <div class="admin-field-row">
            <select id="q-answer-${unit.key}">
              <option value="0">Correct: Option A</option>
              <option value="1">Correct: Option B</option>
              <option value="2">Correct: Option C</option>
              <option value="3">Correct: Option D</option>
            </select>
          </div>
          <textarea rows="2" placeholder="Explanation (shown after answering)" id="q-exp-${unit.key}"></textarea>
          <button class="admin-btn-sm" onclick="adminAddQuestion('${unit.key}')">${icon("plus")} Add question</button>
        </div>
      </div>
    `;

    const usesActivities = courseUsesActivities(course);
    return `
      <div class="admin-lesson-block admin-unit-block" id="admin-unit-${unit.key}">
              <div class="admin-lesson-head">
          <h4>${unit.title}${unit.comingSoon ? `<span class="admin-soon-tag">Coming soon</span>` : ""}</h4>
          <div style="display:flex;gap:8px;">
            <button class="admin-btn-sm ghost" onclick="adminToggleComingSoon('${unit.key}','unit')">
              ${unit.comingSoon ? "Make available" : "Mark coming soon"}
            </button>
            <button class="admin-btn-sm danger" onclick="adminDeleteUnit('${unit.key}')">${icon("trash")} Delete unit</button>
          </div>
        </div>
        ${videoHtml}
        ${usesActivities ? adminActivityEditorHtml(unit) : ""}
        ${articleHtml}
        ${usesActivities ? "" : practiceHtml}
      </div>
    `;
  }).join("");

  const modeIsActivity = courseUsesActivities(course);
  editor.innerHTML = `
    <h3 style="margin-bottom:12px;">${course.title}</h3>
    <div class="admin-seed-banner admin-mode-banner">
      <div>${modeIsActivity
        ? "This course uses <strong>Activities</strong> — an interactive worksheet in each unit that saves students' answers automatically. Practice questions are hidden."
        : "This course uses <strong>Practice questions</strong>, like the cluster exam courses."}
        ${course.mode ? "" : `<span style="color:var(--muted);"> Set automatically from its category.</span>`}</div>
      <button class="admin-btn-sm ghost" onclick="adminSetCourseMode('${course.id}', '${modeIsActivity ? "quiz" : "activity"}')">
        Switch to ${modeIsActivity ? "practice questions" : "activities"}
      </button>
    </div>
    ${unitsHtml || `<div class="admin-empty-state">No units yet. Add the first one below.</div>`}
    <div class="admin-lesson-block" style="border-style:dashed;">
      <h4 style="margin-bottom:10px;">${icon("plus")} Add a new unit</h4>
      <div class="admin-field-row">
        <input type="text" placeholder="Unit title (e.g. Unit 21: Marketing Math)" id="new-unit-title">
        <input type="text" placeholder="YouTube URL" id="new-unit-url">
        <input type="number" placeholder="XP (default 25)" id="new-unit-xp" style="max-width:120px;">
        <button class="admin-btn-sm" onclick="adminAddUnit('${course.id}')">${icon("plus")} Add unit</button>
      </div>
      <div style="font-size:12px;color:var(--muted);">${modeIsActivity
        ? "A new unit starts with its video and an empty activity. Add the worksheet questions from the unit block once it appears."
        : "A new unit starts with its video and an empty practice quiz. Add the PDF article and the questions from the unit block once it appears."}</div>
    </div>
  `;
}

async function saveCourseLessons(courseId, lessons) {
  await setDoc(doc(db, "courses", courseId), { lessons }, { merge: true });
  const course = courses.find(c => c.id === courseId);
  if (course) course.lessons = lessons;
}

// Puts a newly created part right after the last existing part of its unit, so
// the flat lessons array stays grouped in reading order.
function insertIntoUnit(lessons, unitKey, newLesson) {
  let lastIdx = -1;
  lessons.forEach((l, i) => { if (unitKeyFor(l) === unitKey) lastIdx = i; });
  if (lastIdx === -1) return [...lessons, newLesson];
  return [...lessons.slice(0, lastIdx + 1), newLesson, ...lessons.slice(lastIdx + 1)];
}

window.adminSaveVideo = async function(unitKey) {
  const course = courses.find(c => c.id === adminSelectedCourseId);
  if (!course) return;

  const title = document.getElementById(`v-title-${unitKey}`).value.trim();
  const url = document.getElementById(`v-url-${unitKey}`).value.trim();
  const xp = Number(document.getElementById(`v-xp-${unitKey}`).value) || 25;
  if (!title) return alert("Please give the unit a title.");

  let lessons = [...course.lessons];
  const existing = lessons.find(l => unitKeyFor(l) === unitKey && !["quiz", "article", "activity"].includes(l.type));

  if (existing) {
    existing.title = title;
    existing.url = url;
    existing.xp = xp;
  } else {
    lessons = insertIntoUnit(lessons, unitKey, {
      id: `${unitKey}-video`, title, type: "youtube", url, xp, duration: "10 min"
    });
  }

  try {
    await saveCourseLessons(course.id, lessons);
    renderAdminPanel();
    renderCourseGrid();
    renderFeaturedCourses();
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
};

window.adminSaveArticle = async function(unitKey) {
  const course = courses.find(c => c.id === adminSelectedCourseId);
  if (!course) return;

  const url = document.getElementById(`art-url-${unitKey}`).value.trim();
  const xp = Number(document.getElementById(`art-xp-${unitKey}`).value) || 15;

  let lessons = [...course.lessons];
  const existing = lessons.find(l => unitKeyFor(l) === unitKey && l.type === "article");

  if (!url) {
    if (!existing) return alert("Paste the PDF path first, then save.");
    if (!confirm("Clearing the URL removes the Article tab from this unit. Continue?")) return;
    lessons = lessons.filter(l => l.id !== existing.id);
  } else if (existing) {
    existing.url = url;
    existing.xp = xp;
  } else {
    const unit = buildUnits(course).find(u => u.key === unitKey);
    lessons = insertIntoUnit(lessons, unitKey, {
      id: `${unitKey}-article`,
      title: `${unit ? unit.title : "Unit"} — Article`,
      type: "article", url, xp, duration: "5 min"
    });
  }

  try {
    await saveCourseLessons(course.id, lessons);
    renderAdminPanel();
    renderCourseGrid();
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
};

window.adminAddUnit = async function(courseId) {
  const course = courses.find(c => c.id === courseId);
  if (!course) return;

  const title = document.getElementById("new-unit-title").value.trim();
  const url = document.getElementById("new-unit-url").value.trim();
  const xp = Number(document.getElementById("new-unit-xp").value) || 25;

  if (!title || !url) return alert("Please enter a title and a YouTube URL.");

  const unitKey = `${courseId}-u${Date.now()}`;
  const videoLesson = { id: `${unitKey}-video`, title, type: "youtube", url, xp, duration: "10 min" };
  const secondPart = courseUsesActivities(course)
    ? { id: `${unitKey}-activity`, title: `${title} — Activity`, type: "activity", xp, duration: "15 min", activityTitle: "", instructions: "", fields: [] }
    : { id: `${unitKey}-quiz`, title: `${title} — Practice Quiz`, type: "quiz", xp, duration: "5 min", questions: [] };

  try {
    await saveCourseLessons(courseId, [...course.lessons, videoLesson, secondPart]);
    renderAdminPanel();
    renderCourseGrid();
    renderFeaturedCourses();
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
};

window.adminDeleteUnit = async function(unitKey) {
  const course = courses.find(c => c.id === adminSelectedCourseId);
  if (!course) return;
  if (!confirm("Delete this whole unit — video, article, and practice questions or activity? This cannot be undone. Students' saved activity answers stay in the database but no longer show anywhere.")) return;

  const newLessons = course.lessons.filter(l => unitKeyFor(l) !== unitKey);
  try {
    await saveCourseLessons(course.id, newLessons);
    renderAdminPanel();
    renderCourseGrid();
    renderFeaturedCourses();
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
};

// Flags parts of a unit as coming soon. Nothing is deleted and no one's
// progress is touched — flip it back and everything is exactly where it was.
window.adminToggleComingSoon = async function(unitKey, scope) {
  const course = courses.find(c => c.id === adminSelectedCourseId);
  if (!course) return;

  const inUnit = course.lessons.filter(l => unitKeyFor(l) === unitKey);
  const targets = scope === "unit" ? inUnit : inUnit.filter(l => {
    if (scope === "quiz") return l.type === "quiz";
    if (scope === "article") return l.type === "article";
    if (scope === "activity") return l.type === "activity";
    return !["quiz", "article", "activity"].includes(l.type);
  });
  if (!targets.length) return;

  const next = !targets.every(l => l.comingSoon);
  const lessons = course.lessons.map(l =>
    targets.some(t => t.id === l.id) ? { ...l, comingSoon: next } : l
  );

  try {
    await saveCourseLessons(course.id, lessons);
    renderAdminPanel();
    renderCourseGrid();
    renderFeaturedCourses();
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
};

window.adminDeleteLesson = async function(lessonId) {
  const course = courses.find(c => c.id === adminSelectedCourseId);
  if (!course) return;
  if (!confirm("Delete this part of the unit? This cannot be undone.")) return;

  const newLessons = course.lessons.filter(l => l.id !== lessonId);
  try {
    await saveCourseLessons(course.id, newLessons);
    renderAdminPanel();
    renderCourseGrid();
    renderFeaturedCourses();
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
};

window.adminAddQuestion = async function(unitKey) {
  const course = courses.find(c => c.id === adminSelectedCourseId);
  if (!course) return;

  const qText = document.getElementById(`q-text-${unitKey}`).value.trim();
  const opts = [0, 1, 2, 3].map(i => document.getElementById(`q-opt${i}-${unitKey}`).value.trim());
  const answer = Number(document.getElementById(`q-answer-${unitKey}`).value);
  const explanation = document.getElementById(`q-exp-${unitKey}`).value.trim();

  if (!qText || opts.some(o => !o)) return alert("Please fill in the question and all four options.");

  let lessons = [...course.lessons];
  let quiz = lessons.find(l => unitKeyFor(l) === unitKey && l.type === "quiz");

  if (!quiz) {
    const unit = buildUnits(course).find(u => u.key === unitKey);
    quiz = {
      id: `${unitKey}-quiz`,
      title: `${unit ? unit.title : "Unit"} — Practice Quiz`,
      type: "quiz", xp: 25, duration: "5 min", questions: []
    };
    lessons = insertIntoUnit(lessons, unitKey, quiz);
  }

  quiz.questions = [...(quiz.questions || []), { q: qText, options: opts, answer, explanation }];

  try {
    await saveCourseLessons(course.id, lessons);
    renderAdminPanel();
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
};

window.adminDeleteQuestion = async function(unitKey, questionIndex) {
  const course = courses.find(c => c.id === adminSelectedCourseId);
  if (!course) return;
  const quiz = course.lessons.find(l => unitKeyFor(l) === unitKey && l.type === "quiz");
  if (!quiz) return;

  quiz.questions = (quiz.questions || []).filter((_, i) => i !== questionIndex);

  try {
    await saveCourseLessons(course.id, course.lessons);
    renderAdminPanel();
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
};

// ========================= ADMIN: ACTIVITY BUILDER =========================
// Builds the worksheet for one unit. Each question is saved as its own field
// with a permanent id, so editing or reordering questions later never mixes
// up answers students have already typed.

function adminActivityEditorHtml(unit) {
  const a = unit.activity;
  const key = unit.key;
  let num = 0;

  const fieldsHtml = a && (a.fields || []).length
    ? a.fields.map((f, i) => {
        if (f.type !== "section") num++;
        const label = f.type === "section"
          ? `<strong>Section:</strong> ${esc(f.label)}`
          : `<strong>Q${num}:</strong> ${esc(f.label)}`;
        const opts = (f.options || []).length
          ? `<div style="margin-top:6px;font-size:13px;color:var(--muted);">${f.options.map(o => `· ${esc(o)}`).join("<br>")}</div>`
          : "";
        return `
          <div class="admin-question-card">
            <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;">
              <div>
                ${label}
                <div style="font-size:12px;color:var(--muted);margin-top:2px;">${ACTIVITY_FIELD_TYPES[f.type] || esc(f.type)}${f.help ? ` · ${esc(f.help)}` : ""}</div>
                ${opts}
              </div>
              <div style="display:flex;gap:6px;flex-shrink:0;">
                <button class="admin-btn-sm ghost" title="Move up" onclick="adminMoveActivityField('${key}', ${i}, -1)" ${i === 0 ? "disabled" : ""}>↑</button>
                <button class="admin-btn-sm ghost" title="Move down" onclick="adminMoveActivityField('${key}', ${i}, 1)" ${i === a.fields.length - 1 ? "disabled" : ""}>↓</button>
                <button class="admin-btn-sm danger" onclick="adminDeleteActivityField('${key}', ${i})">${icon("trash")}</button>
              </div>
            </div>
          </div>`;
      }).join("")
    : `<div style="color:var(--muted);font-size:13px;margin-bottom:10px;">No questions yet. Add the first one below — students won't see the Activity tab until there's at least one question.</div>`;

  return `
    <div class="admin-unit-part">
      <div class="admin-unit-part-label">${icon("pencil")} Activity worksheet${a ? `<button class="admin-btn-sm ghost admin-soon-toggle" onclick="adminToggleComingSoon('${key}','activity')">${a.comingSoon ? "Make available" : "Coming soon"}</button>` : ""}</div>
      <div class="admin-kpi-form">
        <input type="text" id="act-title-${key}" placeholder="Worksheet title (e.g. Build Your Brand Identity)" value="${a ? esc(a.activityTitle || "") : ""}">
        <textarea id="act-instr-${key}" rows="2" placeholder="Instructions shown at the top (e.g. Pick a local business and complete each section.)">${a ? esc(a.instructions || "") : ""}</textarea>
        <div class="admin-field-row">
          <input type="number" id="act-xp-${key}" placeholder="XP" style="max-width:110px;" value="${a ? a.xp : 25}">
          <button class="admin-btn-sm" onclick="adminSaveActivityInfo('${key}')">Save title &amp; instructions</button>
        </div>
      </div>
      ${fieldsHtml}
      <div class="admin-add-question-form">
        <div class="admin-field-row">
          <select id="actf-type-${key}">
            ${Object.entries(ACTIVITY_FIELD_TYPES).map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}
          </select>
        </div>
        <textarea rows="2" placeholder="Question text (or the section heading)" id="actf-label-${key}"></textarea>
        <input type="text" class="admin-act-help" placeholder="Hint shown under the question (optional)" id="actf-help-${key}">
        <textarea rows="3" placeholder="Answer choices, one per line (only for multiple choice and checkboxes)" id="actf-opts-${key}"></textarea>
        <button class="admin-btn-sm" onclick="adminAddActivityField('${key}')">${icon("plus")} Add to worksheet</button>
      </div>
    </div>
  `;
}

// Finds the unit's activity lesson, creating it if this unit doesn't have one
// yet (units made before activities existed).
function adminEnsureActivity(course, unitKey) {
  let lessons = [...course.lessons];
  let act = lessons.find(l => unitKeyFor(l) === unitKey && l.type === "activity");
  if (!act) {
    const unit = buildUnits(course).find(u => u.key === unitKey);
    act = {
      id: `${unitKey}-activity`,
      title: `${unit ? unit.title : "Unit"} — Activity`,
      type: "activity", xp: 25, duration: "15 min",
      activityTitle: "", instructions: "", fields: []
    };
    lessons = insertIntoUnit(lessons, unitKey, act);
  }
  return { lessons, act };
}

async function adminSaveActivityLessons(course, lessons) {
  try {
    await saveCourseLessons(course.id, lessons);
    renderAdminPanel();
    renderCourseGrid();
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
}

window.adminSaveActivityInfo = async function(unitKey) {
  const course = courses.find(c => c.id === adminSelectedCourseId);
  if (!course) return;
  const { lessons, act } = adminEnsureActivity(course, unitKey);
  act.activityTitle = document.getElementById(`act-title-${unitKey}`).value.trim();
  act.instructions = document.getElementById(`act-instr-${unitKey}`).value.trim();
  act.xp = Number(document.getElementById(`act-xp-${unitKey}`).value) || 25;
  await adminSaveActivityLessons(course, lessons);
};

window.adminAddActivityField = async function(unitKey) {
  const course = courses.find(c => c.id === adminSelectedCourseId);
  if (!course) return;

  const type = document.getElementById(`actf-type-${unitKey}`).value;
  const label = document.getElementById(`actf-label-${unitKey}`).value.trim();
  const help = document.getElementById(`actf-help-${unitKey}`).value.trim();
  const options = document.getElementById(`actf-opts-${unitKey}`).value
    .split("\n").map(s => s.trim()).filter(Boolean);

  if (!label) return alert("Type the question (or section heading) first.");
  if ((type === "choice" || type === "checklist") && options.length < 2) {
    return alert("Multiple choice and checkbox questions need at least two answer choices, one per line.");
  }

  const { lessons, act } = adminEnsureActivity(course, unitKey);
  const field = { id: `f${Date.now().toString(36)}`, type, label };
  if (help) field.help = help;
  if (type === "choice" || type === "checklist") field.options = options;
  act.fields = [...(act.fields || []), field];

  await adminSaveActivityLessons(course, lessons);
};

window.adminDeleteActivityField = async function(unitKey, index) {
  const course = courses.find(c => c.id === adminSelectedCourseId);
  if (!course) return;
  if (!confirm("Remove this from the worksheet? Answers students already gave to it stay saved but stop showing.")) return;
  const { lessons, act } = adminEnsureActivity(course, unitKey);
  act.fields = (act.fields || []).filter((_, i) => i !== index);
  await adminSaveActivityLessons(course, lessons);
};

window.adminMoveActivityField = async function(unitKey, index, dir) {
  const course = courses.find(c => c.id === adminSelectedCourseId);
  if (!course) return;
  const { lessons, act } = adminEnsureActivity(course, unitKey);
  const fields = [...(act.fields || [])];
  const to = index + dir;
  if (to < 0 || to >= fields.length) return;
  [fields[index], fields[to]] = [fields[to], fields[index]];
  act.fields = fields;
  await adminSaveActivityLessons(course, lessons);
};

// Flips a course between Activities and Practice questions. Nothing is
// deleted either way — the other kind is just hidden until you switch back.
window.adminSetCourseMode = async function(courseId, mode) {
  if (!isAdmin(currentUser)) return;
  const course = courses.find(c => c.id === courseId);
  if (!course) return;
  try {
    await setDoc(doc(db, "courses", courseId), { mode }, { merge: true });
    course.mode = mode;
    renderAdminPanel();
    renderCourseGrid();
    renderFeaturedCourses();
  } catch (e) {
    console.error("Couldn't change course mode:", e);
    alert("Couldn't save that — check the console.");
  }
};

// One-time helper: pushes the bundled courses.json into Firestore.
window.adminSeedCourses = async function() {
  if (!isAdmin(currentUser)) return;
  if (!confirm("Import courses.json into the database? This will overwrite any Firestore course documents with the same IDs.")) return;

  try {
    const r = await fetch("courses.json");
    const data = await r.json();
    for (const raw of data) {
      const course = normalizeCourse(raw);
      await setDoc(doc(db, "courses", course.id), course);
    }
    alert("Courses imported! Reloading...");
    await loadCourses();
    renderAdminPanel();
  } catch (e) {
    console.error("Failed to seed courses:", e);
    alert("Import failed — check the console for details.");
  }
};

// ========================================================================
// ========================= STUDY PLANNER ================================
// ========================================================================
// Three paths, all driven off the events the student saved on their Profile:
//
//   exam      -> their cluster exam. Which video to watch, which practice
//                questions to run, sized to the days they actually have.
//                No PIs — those belong to the roleplay path.
//   roleplay  -> their roleplay event, mapped to its course. Each session
//                walks watch -> study these PIs -> run a practice roleplay.
//   prepared  -> their written event, mapped to its course. Each session is
//                one section of the entry to actually write.
//
// Nothing here calls a model. Roleplay scenarios come from a template bank,
// and prepared-event sections come from the rubric an admin entered under
// Admin > Rubrics whenever one exists — so a student is never handed an
// invented event format.

let plannerMode = null;

/* ---------- profile event -> course + PI cluster ---------- */

const PLANNER_CLUSTER_COURSE = {
  "business administration core": "business-admin-core",
  "business management and administration": "business-management",
  "entrepreneurship": "entrepreneurship-cluster",
  "finance": "finance",
  "hospitality and tourism": "hospitality",
  "marketing": "marketing",
  "personal financial literacy": "pfl-cluster"
};

// Roleplay event code -> the course it belongs to, and the cluster its PIs
// come from. DECA revises this list most years; edit here and nothing else
// needs to change.
const PLANNER_RP_EVENTS = {
  PBM:  { course: "principles",        cluster: "Business Management" },
  PEN:  { course: "principles",        cluster: "Entrepreneurship" },
  PFN:  { course: "principles",        cluster: "Finance" },
  PHT:  { course: "principles",        cluster: "Hospitality" },
  PMK:  { course: "principles",        cluster: "Marketing" },
  ACT:  { course: "individual-series", cluster: "Finance" },
  AAM:  { course: "individual-series", cluster: "Marketing" },
  ASM:  { course: "individual-series", cluster: "Marketing" },
  BFS:  { course: "individual-series", cluster: "Finance" },
  BSM:  { course: "individual-series", cluster: "Marketing" },
  ENT:  { course: "individual-series", cluster: "Entrepreneurship" },
  FMS:  { course: "individual-series", cluster: "Marketing" },
  HLM:  { course: "individual-series", cluster: "Hospitality" },
  HRM:  { course: "individual-series", cluster: "Business Management" },
  MCS:  { course: "individual-series", cluster: "Marketing" },
  QSRM: { course: "individual-series", cluster: "Hospitality" },
  RFSM: { course: "individual-series", cluster: "Hospitality" },
  RMS:  { course: "individual-series", cluster: "Marketing" },
  SEM:  { course: "individual-series", cluster: "Marketing" },
  BLTDM:{ course: "team-decision",     cluster: "Business Management" },
  BTDM: { course: "team-decision",     cluster: "Marketing" },
  ETDM: { course: "team-decision",     cluster: "Entrepreneurship" },
  FTDM: { course: "team-decision",     cluster: "Finance" },
  HTDM: { course: "team-decision",     cluster: "Hospitality" },
  MTDM: { course: "team-decision",     cluster: "Marketing" },
  STDM: { course: "team-decision",     cluster: "Marketing" },
  TTDM: { course: "team-decision",     cluster: "Hospitality" },
  PFL:  { course: "pfl-event",         cluster: "Personal Financial Literacy" },
  FCE:  { course: "professional-selling", cluster: "Finance" },
  HTPS: { course: "professional-selling", cluster: "Hospitality" },
  PSE:  { course: "professional-selling", cluster: "Marketing" }
};

// Written event code -> course + which section template to walk through.
const PLANNER_WRITTEN_EVENTS = {
  BOR:  { course: "business-research",         family: "research",         cluster: "Marketing" },
  BMOR: { course: "business-research",         family: "research",         cluster: "Marketing" },
  FOR:  { course: "business-research",         family: "research",         cluster: "Finance" },
  HTOR: { course: "business-research",         family: "research",         cluster: "Hospitality" },
  SEOR: { course: "business-research",         family: "research",         cluster: "Marketing" },
  EBG:  { course: "entrepreneurship-events",   family: "entrepreneurship", cluster: "Entrepreneurship" },
  EFB:  { course: "entrepreneurship-events",   family: "entrepreneurship", cluster: "Entrepreneurship" },
  EIB:  { course: "entrepreneurship-events",   family: "entrepreneurship", cluster: "Entrepreneurship" },
  EIP:  { course: "entrepreneurship-events",   family: "entrepreneurship", cluster: "Entrepreneurship" },
  IBP:  { course: "entrepreneurship-events",   family: "entrepreneurship", cluster: "Entrepreneurship" },
  ESB:  { course: "entrepreneurship-events",   family: "entrepreneurship", cluster: "Entrepreneurship" },
  IMCE: { course: "integrated-marketing",      family: "imc",              cluster: "Marketing" },
  IMCP: { course: "integrated-marketing",      family: "imc",              cluster: "Marketing" },
  IMCS: { course: "integrated-marketing",      family: "imc",              cluster: "Marketing" },
  PMBS: { course: "project-management",        family: "project",          cluster: "Business Management" },
  PMCD: { course: "project-management",        family: "project",          cluster: "Business Management" },
  PMCA: { course: "project-management",        family: "project",          cluster: "Marketing" },
  PMCG: { course: "project-management",        family: "project",          cluster: "Marketing" },
  PMFL: { course: "project-management",        family: "project",          cluster: "Personal Financial Literacy" },
  PMSP: { course: "project-management",        family: "project",          cluster: "Marketing" }
};

function plannerNorm(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}

// "Unit 2: Channel Management" -> "channel management"
function plannerUnitArea(title) {
  return plannerNorm(String(title || "").replace(/^unit\s*\d+\s*:?\s*/i, ""));
}

// Profile values are stored as "Retail Merchandising Series (RMS)".
function plannerEventCode(label) {
  return (String(label || "").match(/\(([^)]+)\)\s*$/) || [])[1] || "";
}

function plannerCourseById(id) {
  return courses.find(c => c.id === id) || null;
}

/* ---------- PI selection (roleplay only) ---------- */

function plannerKpiPool(clusterName) {
  const name = plannerNorm(clusterName);
  if (!name) return kpis;
  const matched = kpis.filter(k =>
    plannerNorm(`${k.cluster || ""} ${(k.appearsIn || []).join(" ")}`).includes(name)
  );
  // A thin match usually means the cluster is worded differently in the data
  // than in our map — better to plan from everything than from nothing.
  return matched.length >= 8 ? matched : kpis;
}

// Lower DECA level first (a Prerequisite PI is likelier to appear and is worth
// locking in early), then PIs that actually have study notes written.
const KPI_LEVEL_ORDER = { PQ: 0, CS: 1, SP: 2, SU: 3, MN: 4 };

function plannerRankedKpis(clusterName) {
  const pool = plannerKpiPool(clusterName);
  return [...pool].sort((a, b) => {
    const la = KPI_LEVEL_ORDER[String(a.level || "").toUpperCase()] ?? 2;
    const lb = KPI_LEVEL_ORDER[String(b.level || "").toUpperCase()] ?? 2;
    const na = (a.explanation || a.sampleAnswer) ? 0 : 1;
    const nb = (b.explanation || b.sampleAnswer) ? 0 : 1;
    return (la * 2 + na) - (lb * 2 + nb) ||
      String(a.code || "").localeCompare(String(b.code || "")) ||
      String(a.title || "").localeCompare(String(b.title || ""));
  });
}

// Hands out PIs area-first, then falls back to the next unused ranked PI, so
// a session is never short just because its area has no indicators left.
function plannerAllocator(ranked) {
  const used = new Set();
  const buckets = new Map();
  ranked.forEach(k => {
    const key = plannerNorm(k.area || k.element);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(k);
  });

  return function take(areaNames, n) {
    const out = [];
    const wanted = (areaNames || []).map(plannerNorm).filter(Boolean);

    wanted.forEach(w => {
      for (const [key, list] of buckets) {
        if (out.length >= n) break;
        if (key !== w && !key.includes(w) && !w.includes(key)) continue;
        for (const k of list) {
          if (out.length >= n) break;
          if (!used.has(k.id)) { used.add(k.id); out.push(k.id); }
        }
      }
    });

    for (const k of ranked) {
      if (out.length >= n) break;
      if (!used.has(k.id)) { used.add(k.id); out.push(k.id); }
    }
    return out;
  };
}

/* ---------- timeline ---------- */

function plannerTimeline(conferenceDate, daysPerWeek) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(conferenceDate + "T00:00:00");
  const daysUntil = Math.max(1, Math.round((target - today) / 86400000));
  const studyDays = Math.max(1, daysUntil - 1); // leave the day before free
  const slots = Math.max(1, Math.round((studyDays / 7) * daysPerWeek));
  return { today, daysUntil, studyDays, slots };
}

function plannerStampDates(sessions, timeline) {
  sessions.forEach((s, i) => {
    s.num = i + 1;
    const offset = Math.min(
      timeline.studyDays,
      Math.round(i * (timeline.studyDays / Math.max(1, sessions.length)))
    );
    s.date = new Date(timeline.today.getTime() + offset * 86400000).toISOString().slice(0, 10);
    s.week = Math.floor(offset / 7) + 1;
    s.done = false;
    s.rpOffset = 0;
  });
  return sessions;
}

/* ---------- roleplay scenario bank ---------- */

const RP_TEMPLATE_SETS = [
  {
    match: /promotion|advertis|public relations/i,
    items: [
      { role: "marketing coordinator", org: "a family-owned bakery opening a second location across town", judge: "owner", task: "The owner wants the new location busy from day one but has a small budget and no email list." },
      { role: "promotions assistant", org: "a minor league baseball team", judge: "director of promotions", task: "Weeknight attendance is half what weekend games draw, and the team wants seats filled Tuesday through Thursday." }
    ]
  },
  {
    match: /channel|distribut|supply chain|logistic/i,
    items: [
      { role: "operations associate", org: "a skincare brand that has only ever sold on its own website", judge: "vice president of sales", task: "A national retailer has offered shelf space, and leadership is split on whether it's worth the loss of control." },
      { role: "distribution analyst", org: "a regional snack manufacturer", judge: "distribution manager", task: "Two wholesalers are covering overlapping territory and both are asking for exclusivity." }
    ]
  },
  {
    match: /\bselling\b|\bsales\b|professional selling/i,
    items: [
      { role: "sales associate", org: "a locally owned running shoe store", judge: "store manager", task: "A customer keeps coming in, trying on shoes, then buying online for a few dollars less." },
      { role: "account representative", org: "a commercial cleaning company", judge: "sales manager", task: "A long-time client is comparing quotes from a cheaper competitor and wants your pricing justified." }
    ]
  },
  {
    match: /pricing|price/i,
    items: [
      { role: "pricing analyst", org: "a chain of three coffee shops near a college campus", judge: "district manager", task: "Supplier costs rose 18% this year and no price has changed since the shops opened." },
      { role: "assistant manager", org: "an independent bookstore", judge: "owner", task: "The owner wants a discount event but worries about training customers to wait for sales." }
    ]
  },
  {
    match: /product\/service|product management|branding/i,
    items: [
      { role: "product assistant", org: "a smoothie franchise", judge: "regional director", task: "Two menu items are 4% of sales and slow down every order — the director wants a recommendation on the menu mix." },
      { role: "brand associate", org: "a 40-year-old hardware store", judge: "owner", task: "A big-box competitor opened two miles away and the store needs to decide what it stands for." }
    ]
  },
  {
    match: /marketing-information|market research|marketing research|information management/i,
    items: [
      { role: "marketing research assistant", org: "a fitness studio chain", judge: "marketing director", task: "Memberships are cancelled at three months and nobody knows why — you've been asked how to find out." },
      { role: "data associate", org: "a meal-kit delivery startup", judge: "chief marketing officer", task: "The company collects enormous amounts of customer data and has never used any of it to make a decision." }
    ]
  },
  {
    match: /customer relation/i,
    items: [
      { role: "guest services lead", org: "a mid-size hotel", judge: "general manager", task: "Reviews are strong on cleanliness and weak on how guests are treated at check-in." },
      { role: "customer experience associate", org: "an online electronics retailer", judge: "operations manager", task: "Returns are handled well, but customers who return an item almost never buy again." }
    ]
  },
  {
    match: /financial analysis|accounting|financial|credit|investment|insurance/i,
    items: [
      { role: "finance intern", org: "a food truck operator planning a second truck", judge: "owner", task: "The owner is profitable on paper but keeps running short on cash before month end." },
      { role: "financial associate", org: "a nonprofit youth sports league", judge: "board treasurer", task: "The board wants to know whether the league can afford lower registration fees next season." }
    ]
  },
  {
    match: /business law|legal|ethic|risk management/i,
    items: [
      { role: "operations assistant", org: "a catering company", judge: "owner", task: "A supplier delivered spoiled product two hours before an event and the contract language is unclear." },
      { role: "management trainee", org: "a retail clothing chain", judge: "store director", task: "An employee has been posting about internal decisions online and there's no policy covering it." }
    ]
  },
  {
    match: /human resource|staffing|talent|professional development|emotional intelligence/i,
    items: [
      { role: "assistant manager", org: "a quick-serve restaurant", judge: "district manager", task: "Turnover is 90% a year and every new hire is trained by whoever happens to be on shift." },
      { role: "human resources assistant", org: "a landscaping company", judge: "operations director", task: "Two crew leads are in open conflict and it's affecting scheduling." }
    ]
  },
  {
    match: /operation|quality management|safety|project management/i,
    items: [
      { role: "operations associate", org: "a bike repair shop", judge: "owner", task: "Turnaround time has doubled during the busy season and customers are going elsewhere." },
      { role: "shift supervisor", org: "a grocery store", judge: "store manager", task: "Checkout lines back up every day between 4 and 6 p.m. on the same staffing as the rest of the day." }
    ]
  },
  {
    match: /econom|entrepreneur|strategic management|market planning/i,
    items: [
      { role: "business consultant", org: "a small tutoring company", judge: "founder", task: "The founder wants to expand into a neighboring city without checking whether the demand is there." },
      { role: "strategy intern", org: "a subscription board game company", judge: "chief executive officer", task: "Growth has flattened and leadership is deciding between a new product line and a new market." }
    ]
  }
];

const RP_TEMPLATES_GENERIC = [
  { role: "management trainee", org: "a mid-size retail business", judge: "store manager", task: "The manager wants your recommendation on a decision the business has been putting off." },
  { role: "business associate", org: "a growing local service company", judge: "owner", task: "The owner needs a clear explanation before committing to a change that affects the whole team." },
  { role: "assistant manager", org: "a regional franchise location", judge: "district manager", task: "The district manager wants to understand your reasoning before approving the plan." }
];

function plannerScenarioBank(area) {
  const set = RP_TEMPLATE_SETS.find(s => s.match.test(area || ""));
  return set ? set.items.concat(RP_TEMPLATES_GENERIC) : RP_TEMPLATES_GENERIC;
}

// Deliberately soft on specifics — DECA revises these, and a confidently wrong
// prep time is worse than telling a student to check.
function plannerRoleplayFormat(eventLabel) {
  const e = String(eventLabel || "");
  if (/TDM|Team Decision/i.test(e)) {
    return { label: "Team Decision Making", detail: "30 minutes of prep, a presentation with your partner, 7 performance indicators" };
  }
  if (/PSE|FCE|HTPS|Selling|Consulting/i.test(e)) {
    return { label: "Professional Selling / Consulting", detail: "no on-site prep — you build and rehearse this in advance" };
  }
  if (/^Principles|\(P[BEFHM]/i.test(e)) {
    return { label: "Principles event", detail: "10 minutes of prep, up to 10 minutes with the judge, 4 performance indicators" };
  }
  return { label: "Individual Series", detail: "10 minutes of prep, up to 10 minutes with the judge, 5 performance indicators" };
}

/* ---------- prepared event section templates ---------- */
// Only used when no rubric has been entered under Admin > Rubrics for this
// event. Anything entered there wins, because it came from the real guidelines.

const WRITTEN_SECTION_TEMPLATES = {
  research: [
    { section: "Executive Summary", goal: "A one-page overview of the whole entry — the problem, what you found, and what you're recommending.", checklist: ["Write this LAST, after everything else is done", "One page, no new information", "A judge who reads only this should understand your recommendation"] },
    { section: "Introduction", goal: "Describe the business or organization and state exactly what you set out to research and why.", checklist: ["Describe the business, its industry, and its customers", "State the research problem in one clear sentence", "Explain why this problem matters to the business"] },
    { section: "Research Methods", goal: "Explain how you gathered your data so a judge could repeat it.", checklist: ["Name your primary and secondary methods", "Give sample size and who you surveyed", "Attach the actual survey or interview questions to the appendix"] },
    { section: "Findings and Conclusions", goal: "Report what the data actually showed, then say what it means.", checklist: ["Use charts or tables — don't make a judge read raw numbers", "Separate what you found from what you concluded", "Tie each conclusion back to a specific finding"] },
    { section: "Proposed Strategic Plan", goal: "The recommendation itself: objectives, activities, timeline, budget, and how success gets measured.", checklist: ["Objectives must be specific and measurable", "Include a timeline and a real budget", "Say how the business will know if it worked"] },
    { section: "Bibliography", goal: "Cite every source you used, in the format your guidelines require.", checklist: ["Every statistic in the entry traces to a source here", "Use one consistent citation format"] },
    { section: "Appendix", goal: "Supporting exhibits — surveys, raw data, anything referenced in the body.", checklist: ["Every appendix item is referenced somewhere in the body", "Confirm whether appendix pages count toward your page limit"] }
  ],
  entrepreneurship: [
    { section: "Executive Summary", goal: "The whole plan in one page — the concept, the market, the money, and the ask.", checklist: ["Write this LAST", "State clearly what you're asking a reader to fund or approve", "No new information that isn't in the body"] },
    { section: "Introduction / Description of the Business", goal: "What the business is, what it sells, and what makes it different.", checklist: ["Describe the product or service concretely", "State the legal structure and ownership", "Name the specific problem the business solves"] },
    { section: "Analysis of the Business Situation", goal: "Industry, competition, target market, and a SWOT the judge can actually believe.", checklist: ["Define the target market with real demographics", "Name specific competitors, not 'other businesses'", "SWOT items should be evidence-backed"] },
    { section: "Planned Operation", goal: "How the business will actually run day to day, plus the marketing plan.", checklist: ["Cover organization, staffing, and location", "Include the full marketing mix", "Explain your channel of distribution"] },
    { section: "Financial Plan", goal: "Startup costs, projected income statement, and where the money comes from.", checklist: ["Show your assumptions, not just the totals", "Project at least the required number of years", "Include a break-even analysis"] },
    { section: "Conclusion", goal: "Close on the growth path and why this business is worth backing.", checklist: ["Restate the ask", "Be specific about what happens after year one"] },
    { section: "Bibliography", goal: "Cite every source behind your market and financial claims.", checklist: ["Every market statistic traces to a source", "One consistent citation format"] },
    { section: "Appendix", goal: "Supporting exhibits — financial detail, samples, research.", checklist: ["Everything here is referenced in the body", "Confirm whether these pages count toward your limit"] }
  ],
  imc: [
    { section: "Executive Summary", goal: "The campaign in one page — what you promoted, to whom, and what happened.", checklist: ["Write this LAST", "Include your headline result", "No new information"] },
    { section: "Description of the Product/Service/Event and Target Market", goal: "What you promoted and exactly who you were trying to reach.", checklist: ["Describe the client and the offering", "Define the target market with real data, not guesses", "Explain why this market was chosen"] },
    { section: "Campaign Objectives", goal: "What the campaign was supposed to achieve, stated so it can be measured.", checklist: ["Every objective has a number and a deadline", "Objectives connect to the target market you just defined"] },
    { section: "Campaign Schedule and Budget", goal: "When each activity ran and what it cost.", checklist: ["Show a real calendar or timeline", "Itemize the budget, including donated value", "Costs should tie to the activities listed next"] },
    { section: "Promotional Activities", goal: "What you actually did, with samples of the work.", checklist: ["Include samples of every major piece", "Explain the reasoning behind each channel choice", "Show the mix — not just social media"] },
    { section: "Evaluation and Recommendations", goal: "Measure against your objectives and say what you'd do differently.", checklist: ["Compare results directly to each stated objective", "Be honest about what underperformed", "Give the client concrete next steps"] },
    { section: "Bibliography", goal: "Cite your research sources.", checklist: ["Market data traces to a source", "One consistent format"] },
    { section: "Appendix", goal: "Campaign samples and supporting exhibits.", checklist: ["Everything is referenced in the body", "Confirm page-limit rules for appendices"] }
  ],
  project: [
    { section: "Executive Summary", goal: "The project in one page — why you ran it, what you did, and the result.", checklist: ["Write this LAST", "Lead with the impact", "No new information"] },
    { section: "Description of the Project", goal: "The rationale and the objectives — why this project, and what success looked like.", checklist: ["Explain the need with evidence, not assumption", "State measurable objectives up front", "Describe who the project served"] },
    { section: "Organization and Implementation", goal: "How the project was planned and carried out: roles, timeline, and budget.", checklist: ["Name who did what", "Include a real timeline and budget", "Describe the obstacles and how you handled them"] },
    { section: "Evaluation and Recommendations", goal: "Measure against your objectives and say what should happen next.", checklist: ["Compare results to each objective directly", "Include evidence of impact", "Give recommendations for continuing the project"] },
    { section: "Bibliography", goal: "Cite every source used.", checklist: ["Statistics trace to sources", "One consistent format"] },
    { section: "Appendix", goal: "Supporting exhibits and documentation.", checklist: ["Everything is referenced in the body", "Confirm page-limit rules for appendices"] }
  ]
};

// Rubric first, template second. A rubric an admin typed in came from the real
// guidelines; the template is only a starting scaffold.
function plannerWrittenSections(eventCode, family) {
  const rubric = rubrics.find(r =>
    (r.eventCode && eventCode && r.eventCode.toLowerCase() === eventCode.toLowerCase())
  );

  if (rubric && (rubric.rubricSections || []).length) {
    return {
      source: "rubric",
      eventName: rubric.eventName,
      sections: rubric.rubricSections.map(s => ({
        section: s.section,
        goal: s.criteria || "Write this section to the standard in your event's guidelines.",
        checklist: []
      }))
    };
  }

  if (rubric && (rubric.requiredText || []).length) {
    return {
      source: "rubric",
      eventName: rubric.eventName,
      sections: rubric.requiredText.map(t => ({
        section: t.phrase,
        goal: "This is required text for your event — it has to appear in the entry exactly as your guidelines word it.",
        checklist: t.points != null ? [`Missing this costs ${t.points} penalty points`] : []
      }))
    };
  }

  return {
    source: "template",
    eventName: "",
    sections: WRITTEN_SECTION_TEMPLATES[family] || WRITTEN_SECTION_TEMPLATES.project
  };
}

/* ---------- setup screen ---------- */

function renderPlannerForm() {
  const setup = document.getElementById("plannerSetup");
  if (!setup) return;

  const cluster = userData?.clusterExam || "";
  const roleplay = userData?.roleplayEvent || "";
  const written = userData?.writtenEvent || "";

  const card = (mode, label, value, blurb) => `
    <button class="pl-mode ${plannerMode === mode ? "active" : ""} ${value ? "" : "empty"}"
            onclick="${value ? `plannerPickMode('${mode}')` : `showTab('profile')`}">
      <span class="pl-mode-label">${label}</span>
      <span class="pl-mode-value">${value ? esc(value) : "Not set — tap to add it on your Profile"}</span>
      <span class="pl-mode-blurb">${blurb}</span>
    </button>
  `;

  const saved = (userData?.studyPlans || {})[plannerMode];

  // The PI-per-session control only appears for roleplay — the exam and
  // written paths don't use performance indicators at all.
  const kpiFieldHtml = plannerMode === "roleplay" ? `
    <div class="form-group">
      <label>Performance Indicators Per Session</label>
      <select id="plannerKpiCount">
        ${[3,4,6,8].map(n => `<option value="${n}" ${String(saved?.kpisPerSession || 4) === String(n) ? "selected" : ""}>${n} PIs${n === 3 ? " — light" : n === 4 ? " — standard" : n === 6 ? " — heavy" : " — cram"}</option>`).join("")}
      </select>
    </div>` : "";

  const formHtml = plannerMode ? `
    <div class="widget planner-form-widget">
      <h3>${plannerMode === "exam" ? "Exam prep plan" : plannerMode === "roleplay" ? "Roleplay prep plan" : "Written entry plan"}</h3>
      <div class="form-group">
        <label>Conference / Test Date</label>
        <input type="date" id="plannerDate" value="${esc(saved?.conferenceDate || "")}">
      </div>
      <div class="form-group">
        <label>Study Days Per Week</label>
        <select id="plannerDays">
          ${[2,3,4,5,6,7].map(n => `<option value="${n}" ${String(saved?.daysPerWeek || 3) === String(n) ? "selected" : ""}>${n} days</option>`).join("")}
        </select>
      </div>
      ${kpiFieldHtml}
      <button class="btn-primary" onclick="generateStudyPlan()">${saved ? "Rebuild My Plan" : "Build My Plan"}</button>
    </div>
  ` : "";

  setup.innerHTML = `
    <div class="pl-mode-label-row">What do you want to study for?</div>
    <div class="pl-modes">
      ${card("roleplay", "My Roleplay", roleplay, "Watch, study the PIs, then run a practice roleplay")}
      ${card("exam", "My Cluster Exam", cluster, "Which videos to watch and which questions to practice")}
      ${card("prepared", "My Prepared Event", written, "Write your entry one section at a time")}
    </div>
    ${formHtml}
  `;

  if (saved) renderPlanResults(saved);
  else document.getElementById("plannerResults").innerHTML = "";
}

window.plannerPickMode = function(mode) {
  plannerMode = mode;
  renderPlannerForm();
};

/* ---------- generation ---------- */

window.generateStudyPlan = async function() {
  if (!plannerMode) return;
  const conferenceDate = document.getElementById("plannerDate").value;
  const daysPerWeek = Number(document.getElementById("plannerDays")?.value) || 3;
  const kpisPerSession = Number(document.getElementById("plannerKpiCount")?.value) || 4;

  if (!conferenceDate) return alert("Pick your conference date first.");
  const timeline = plannerTimeline(conferenceDate, daysPerWeek);
  if (timeline.daysUntil < 1) return alert("That date has already passed — pick your next conference.");
  if (!kpisLoaded && plannerMode === "roleplay") {
    return alert("The performance indicator database is still loading — give it a second and try again.");
  }

  let plan;
  if (plannerMode === "exam") plan = buildExamPlan(timeline, conferenceDate, daysPerWeek);
  else if (plannerMode === "roleplay") plan = buildRoleplayPlan(timeline, conferenceDate, daysPerWeek, kpisPerSession);
  else plan = buildPreparedPlan(timeline, conferenceDate, daysPerWeek);

  if (typeof plan === "string") return alert(plan);

  renderPlanResults(plan);
  await plannerSavePlan(plan);
};

function buildExamPlan(timeline, conferenceDate, daysPerWeek) {
  const label = userData?.clusterExam || "";
  const courseId = PLANNER_CLUSTER_COURSE[plannerNorm(label)];
  const course = plannerCourseById(courseId);
  if (!course) return `We don't have a course for ${label} yet — check back once it's added.`;

  const units = buildUnits(course).filter(u => u.lessons.length);
  if (!units.length) return `${course.title} doesn't have any units yet — check back soon.`;

  const unitsPer = Math.max(1, Math.ceil(units.length / timeline.slots));

  const sessions = [];
  for (let i = 0; i < units.length; i += unitsPer) {
    const chunk = units.slice(i, i + unitsPer);
    sessions.push({
      kind: "unit",
      courseId: course.id,
      unitKeys: chunk.map(u => u.key),
      title: chunk.length === 1
        ? stripUnitSuffix(chunk[0].title)
        : `${stripUnitSuffix(chunk[0].title)} + ${chunk.length - 1} more`,
      kpiIds: []
    });
  }

  // Spare time goes into full timed exams rather than padded content.
  const spare = Math.max(0, timeline.slots - sessions.length - 1);
  for (let i = 0; i < Math.min(spare, 4); i++) {
    sessions.push({
      kind: "review", courseId: course.id,
      title: `Full practice exam #${i + 1}`, unitKeys: [], kpiIds: []
    });
  }

  sessions.push({ kind: "final", courseId: course.id, title: "Final review", unitKeys: [], kpiIds: [] });

  return {
    mode: "exam", conferenceDate, daysPerWeek,
    eventLabel: label, courseId: course.id, courseTitle: course.title,
    daysUntil: timeline.daysUntil,
    unitsCovered: units.length,
    sessions: plannerStampDates(sessions, timeline),
    generatedAt: new Date().toISOString()
  };
}

function buildRoleplayPlan(timeline, conferenceDate, daysPerWeek, kpisPerSession) {
  const label = userData?.roleplayEvent || "";
  const code = plannerEventCode(label);
  const map = PLANNER_RP_EVENTS[code];
  if (!map) return `We don't have ${label || "that event"} mapped yet — pick your roleplay event on your Profile.`;

  let course = plannerCourseById(map.course);
  let units = course ? buildUnits(course).filter(u => u.lessons.length) : [];
  let borrowedFrom = "";

  // Most roleplay courses have no lessons yet. Rather than showing an empty
  // plan, borrow the matching cluster course's units and say so.
  if (!units.length) {
    const fallbackId = PLANNER_CLUSTER_COURSE[plannerNorm(map.cluster)];
    const fallback = plannerCourseById(fallbackId);
    const fallbackUnits = fallback ? buildUnits(fallback).filter(u => u.lessons.length) : [];
    if (fallbackUnits.length) {
      borrowedFrom = fallback.title;
      course = fallback;
      units = fallbackUnits;
    }
  }

  const take = plannerAllocator(plannerRankedKpis(map.cluster));
  const sessions = [];

  if (units.length) {
    const unitsPer = Math.max(1, Math.ceil(units.length / Math.max(1, timeline.slots - 1)));
    for (let i = 0; i < units.length; i += unitsPer) {
      const chunk = units.slice(i, i + unitsPer);
      sessions.push({
        kind: "roleplay",
        courseId: course.id,
        unitKeys: chunk.map(u => u.key),
        area: stripUnitSuffix(chunk[0].title).replace(/^Unit\s*\d+\s*:?\s*/i, ""),
        title: chunk.length === 1 ? stripUnitSuffix(chunk[0].title) : `${stripUnitSuffix(chunk[0].title)} + ${chunk.length - 1} more`,
        kpiIds: take(chunk.map(u => plannerUnitArea(u.title)), kpisPerSession)
      });
    }
  } else {
    // No units anywhere — still give them PI blocks and roleplays.
    const count = Math.max(1, timeline.slots - 1);
    for (let i = 0; i < count; i++) {
      const ids = take([], kpisPerSession);
      if (!ids.length) break;
      const first = kpis.find(k => k.id === ids[0]);
      sessions.push({
        kind: "roleplay", courseId: course ? course.id : "", unitKeys: [],
        area: first?.area || "", title: first?.area || `Practice set ${i + 1}`,
        kpiIds: ids
      });
    }
  }

  sessions.push({ kind: "final", courseId: course ? course.id : "", title: "Timed dress rehearsal", unitKeys: [], kpiIds: [] });

  return {
    mode: "roleplay", conferenceDate, daysPerWeek, kpisPerSession,
    eventLabel: label, eventCode: code,
    courseId: course ? course.id : "", courseTitle: course ? course.title : "",
    borrowedFrom, clusterLabel: map.cluster, daysUntil: timeline.daysUntil,
    kpiCovered: sessions.reduce((n, s) => n + s.kpiIds.length, 0),
    kpiTotal: plannerKpiPool(map.cluster).length,
    sessions: plannerStampDates(sessions, timeline),
    generatedAt: new Date().toISOString()
  };
}

function buildPreparedPlan(timeline, conferenceDate, daysPerWeek) {
  const label = userData?.writtenEvent || "";
  const code = plannerEventCode(label);
  const map = PLANNER_WRITTEN_EVENTS[code];
  if (!map) return `We don't have ${label || "that event"} mapped yet — pick your written event on your Profile.`;

  const course = plannerCourseById(map.course);
  const units = course ? buildUnits(course).filter(u => u.lessons.length) : [];
  const built = plannerWrittenSections(code, map.family);

  // Writing sections aren't interchangeable with study days — group them when
  // time is short, and spend leftover slots on revision instead of filler.
  const writingSlots = Math.max(1, timeline.slots - 2);
  const perSession = Math.max(1, Math.ceil(built.sections.length / writingSlots));

  const sessions = [];
  for (let i = 0; i < built.sections.length; i += perSession) {
    const chunk = built.sections.slice(i, i + perSession);
    sessions.push({
      kind: "written",
      courseId: course ? course.id : "",
      unitKeys: units.length && sessions.length === 0 ? [units[0].key] : [],
      title: chunk.map(s => s.section).join(" + "),
      sections: chunk,
      kpiIds: []
    });
  }

  sessions.push({
    kind: "revise", courseId: course ? course.id : "", unitKeys: [], kpiIds: [],
    title: "Full read-through and revision",
    sections: []
  });
  sessions.push({
    kind: "check", courseId: course ? course.id : "", unitKeys: [], kpiIds: [],
    title: "Run it through the entry checker",
    sections: []
  });

  return {
    mode: "prepared", conferenceDate, daysPerWeek,
    eventLabel: label, eventCode: code,
    courseId: course ? course.id : "", courseTitle: course ? course.title : "",
    sectionSource: built.source, daysUntil: timeline.daysUntil,
    sessions: plannerStampDates(sessions, timeline),
    generatedAt: new Date().toISOString()
  };
}

/* ---------- persistence + interactions ---------- */

async function plannerSavePlan(plan) {
  if (!userData) return;
  userData.studyPlans = { ...(userData.studyPlans || {}), [plan.mode]: plan };
  if (!currentUser) return;
  try {
    await updateDoc(doc(db, "users", currentUser.uid), { studyPlans: userData.studyPlans });
  } catch (e) {
    console.error("Failed to save study plan:", e);
  }
}

function plannerCurrentPlan() {
  return (userData?.studyPlans || {})[plannerMode] || null;
}

window.plannerSetConfidence = async function(kpiId, level) {
  if (!userData) return;
  const map = { ...(userData.kpiConfidence || {}) };
  if (map[kpiId] === level) delete map[kpiId]; else map[kpiId] = level;
  userData.kpiConfidence = map;
  renderPlanResults(plannerCurrentPlan());
  if (!currentUser) return;
  try {
    await updateDoc(doc(db, "users", currentUser.uid), { kpiConfidence: map });
  } catch (e) {
    console.error("Failed to save PI confidence:", e);
  }
};

window.plannerToggleSession = async function(num) {
  const plan = plannerCurrentPlan();
  const session = plan?.sessions?.find(s => s.num === Number(num));
  if (!session) return;
  session.done = !session.done;
  renderPlanResults(plan);
  await plannerSavePlan(plan);
};

window.plannerCycleScenario = async function(num) {
  const plan = plannerCurrentPlan();
  const session = plan?.sessions?.find(s => s.num === Number(num));
  if (!session) return;
  session.rpOffset = (session.rpOffset || 0) + 1;
  renderPlanResults(plan);
  await plannerSavePlan(plan);
};

// The KPI list is capped and cluster-filtered, so widen the filter and seed the
// search first — otherwise the tab opens on a different indicator.
window.plannerOpenKPI = function(kpiId) {
  const k = kpis.find(x => x.id === kpiId);
  if (!k) return;
  kpiActiveCategory = "All KPIs";
  selectedKPIId = kpiId;
  showTab("kpi");
  const box = document.getElementById("kpiSearch");
  if (box) box.value = k.code || k.title;
  renderKPIList();
  window.scrollTo({ top: 0, behavior: "smooth" });
};

/* ---------- rendering ---------- */

function plannerDateLabel(iso) {
  return new Date(iso + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function plannerKpiChipHtml(kpiId) {
  const k = kpis.find(x => x.id === kpiId);
  if (!k) return "";
  const state = (userData?.kpiConfidence || {})[kpiId] || "";
  return `
    <div class="pl-kpi ${state}">
      <button class="pl-kpi-title" onclick="plannerOpenKPI('${kpiId}')" title="Open in the KPI Database">
        ${k.code ? `<span class="pl-kpi-code">${k.code}</span>` : ""}${k.title}
      </button>
      <div class="pl-conf">
        <button class="pl-conf-btn ${state === "solid" ? "on solid" : ""}" onclick="plannerSetConfidence('${kpiId}','solid')">Solid</button>
        <button class="pl-conf-btn ${state === "shaky" ? "on shaky" : ""}" onclick="plannerSetConfidence('${kpiId}','shaky')">Shaky</button>
      </div>
    </div>
  `;
}

function plannerUnitLinksHtml(plan, session, rewatch) {
  const links = (session.unitKeys || []).map(key => {
    const unit = findUnit(session.courseId, key);
    if (!unit) return "";
    return `
      ${unit.video ? `<button class="pl-link" onclick="openUnit('${session.courseId}','${unit.key}','video')">${icon("play")} ${stripUnitSuffix(unit.title)}${rewatch ? " — rewatch" : ""}</button>` : ""}
      ${unit.quiz ? `<button class="pl-link" onclick="openUnit('${session.courseId}','${unit.key}','practice')">${icon("quiz")} Practice questions</button>` : ""}
      ${unit.activity && activityAnswerable(unit.activity).length ? `<button class="pl-link" onclick="openUnit('${session.courseId}','${unit.key}','activity')">${icon("pencil")} Activity</button>` : ""}
      ${unit.article ? `<button class="pl-link" onclick="openUnit('${session.courseId}','${unit.key}','article')">${icon("file")} Article</button>` : ""}
    `;
  }).join("");
  return links.trim() ? `<div class="pl-links">${links}</div>` : `<div class="pl-empty">No material for this unit yet — check back soon.</div>`;
}

function plannerRoleplayHtml(plan, session) {
  const bank = plannerScenarioBank(session.area);
  const t = bank[(session.num + (session.rpOffset || 0)) % bank.length];
  const fmt = plannerRoleplayFormat(plan.eventLabel);

  const pis = (session.kpiIds || []).map(id => kpis.find(k => k.id === id)).filter(Boolean);
  const expectations = pis.filter(k => k.judgeExpectations).slice(0, 3)
    .map(k => `<li>${k.judgeExpectations}</li>`).join("");

  return `
    <div class="pl-rp">
      <div class="pl-rp-meta">${fmt.label} — ${fmt.detail}. Confirm the current format in your event's guidelines.</div>
      <p class="pl-rp-scenario">
        You are a <strong>${t.role}</strong> at ${t.org}. ${t.task}
        The judge is the <strong>${t.judge}</strong> and will hear your recommendation.
      </p>
      <div class="pl-rp-label">Performance indicators you'll be scored on</div>
      <ul class="pl-rp-pis">${pis.map(k => `<li>${k.title}</li>`).join("")}</ul>
      <div class="pl-rp-label">Before you present</div>
      <ul class="pl-rp-check">
        ${expectations || `
          <li>Name each indicator out loud, define it, then apply it to this specific business.</li>
          <li>Give a concrete example — judges mark down answers that stay abstract.</li>`}
        <li>Close with one clear recommendation, then thank the judge.</li>
      </ul>
      <button class="admin-btn-sm ghost" onclick="plannerCycleScenario(${session.num})">Different scenario</button>
    </div>
  `;
}

function plannerWrittenHtml(session) {
  return (session.sections || []).map(s => `
    <div class="pl-written">
      <div class="pl-written-name">${esc(s.section)}</div>
      <p class="pl-written-goal">${esc(s.goal)}</p>
      ${(s.checklist || []).length ? `<ul class="pl-rp-check">${s.checklist.map(c => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}
    </div>
  `).join("");
}

function plannerSessionBody(plan, session) {
  if (session.kind === "unit") {
    return `
      <div class="pl-block-label">${icon("play")} Watch &amp; practice</div>
      ${plannerUnitLinksHtml(plan, session, false)}
    `;
  }

  if (session.kind === "roleplay") {
    return `
      <div class="pl-step">Step 1 — Watch</div>
      ${plannerUnitLinksHtml(plan, session, false)}
      <div class="pl-step">Step 2 — Study these performance indicators</div>
      <div class="pl-kpis">${session.kpiIds.map(plannerKpiChipHtml).join("")}</div>
      <div class="pl-step">Step 3 — Run the practice roleplay out loud</div>
      ${plannerRoleplayHtml(plan, session)}
    `;
  }

  if (session.kind === "written") {
    return `
      <div class="pl-block-label">${icon("clipboard")} Write this section</div>
      ${plannerWrittenHtml(session)}
      ${(session.unitKeys || []).length ? `
        <div class="pl-block-label">${icon("play")} Course material</div>
        ${plannerUnitLinksHtml(plan, session, false)}` : ""}
    `;
  }

  if (session.kind === "review") {
    return `
      <div class="pl-block-label">${icon("timer")} Sit a full timed exam</div>
      <div class="pl-links">
        <button class="pl-link" onclick="openExamSetup('${session.courseId}')">${icon("timer")} Start practice exam</button>
      </div>
      <ul class="pl-rp-check">
        <li>Time yourself properly — pacing is half of what the exam tests.</li>
        <li>Afterward, reopen the unit behind every question you missed.</li>
      </ul>
    `;
  }

  if (session.kind === "revise") {
    return `
      <div class="pl-block-label">${icon("file")} Read it start to finish</div>
      <ul class="pl-rp-check">
        <li>Read the whole entry out loud — that's how you catch sentences that don't work.</li>
        <li>Write the Executive Summary now if you haven't, since everything else is finished.</li>
        <li>Check every heading against the exact wording in your guidelines.</li>
        <li>Give it to your advisor with enough time for them to actually read it.</li>
      </ul>
    `;
  }

  if (session.kind === "check") {
    return `
      <div class="pl-block-label">${icon("clipboard")} Mechanical check</div>
      <div class="pl-links">
        <button class="pl-link" onclick="showTab('prepared')">${icon("clipboard")} Open the entry checker</button>
      </div>
      <ul class="pl-rp-check">
        <li>Export as a PDF from Docs or Word so the page breaks match what a judge sees.</li>
        <li>Fix anything the checker flags, then run it once more.</li>
        <li>The checker catches formatting, not writing quality — your advisor still needs to read it.</li>
      </ul>
    `;
  }

  // final
  const isRp = plan.mode === "roleplay";
  return `
    <div class="pl-block-label">${icon("target")} The day before</div>
    <ul class="pl-rp-check">
      ${isRp ? `
        <li>Run one full roleplay under real timing, out loud, with someone playing the judge.</li>
        <li>Reread every PI you marked shaky — those are the ones that cost points.</li>
        <li>Pack your materials and confirm your event's report time.</li>`
      : `
        <li>Skim every unit title and say out loud what it covers — if you can't, reopen that unit.</li>
        <li>Redo the practice questions you got wrong, not the ones you got right.</li>
        <li>Sleep. A tired brain loses more points than one more hour of review gains.</li>`}
    </ul>
  `;
}

function plannerSessionHtml(plan, session) {
  return `
    <div class="pl-session ${session.done ? "done" : ""} ${session.kind === "final" ? "final" : ""}">
      <div class="pl-head">
        <div class="pl-num">${session.done ? icon("check") : session.num}</div>
        <div class="pl-head-info">
          <div class="pl-title">${esc(session.title)}</div>
          <div class="pl-date">${plannerDateLabel(session.date)}${session.kpiIds?.length ? ` · ${session.kpiIds.length} ${session.kpiIds.length === 1 ? "PI" : "PIs"}` : ""}</div>
        </div>
        <button class="admin-btn-sm ${session.done ? "ghost" : ""}" onclick="plannerToggleSession(${session.num})">
          ${session.done ? "Undo" : "Mark done"}
        </button>
      </div>
      ${plannerSessionBody(plan, session)}
    </div>
  `;
}

function renderPlanResults(plan) {
  const container = document.getElementById("plannerResults");
  if (!container) return;
  if (!plan || !plan.sessions || !plan.sessions.length) { container.innerHTML = ""; return; }

  const doneCount = plan.sessions.filter(s => s.done).length;
  const pct = Math.round((doneCount / plan.sessions.length) * 100);

  const shaky = plan.mode !== "roleplay" ? [] : Object.entries(userData?.kpiConfidence || {})
    .filter(([, v]) => v === "shaky")
    .map(([id]) => kpis.find(k => k.id === id))
    .filter(Boolean);

  const shakyHtml = shaky.length ? `
    <div class="widget pl-shaky">
      <div class="widget-header"><span>Needs another look</span><span class="widget-badge">${shaky.length}</span></div>
      <div class="pl-shaky-list">
        ${shaky.slice(0, 12).map(k => `<button class="pl-shaky-item" onclick="plannerOpenKPI('${k.id}')">${k.title}</button>`).join("")}
      </div>
      ${shaky.length > 12 ? `<div class="pl-empty">+ ${shaky.length - 12} more marked shaky.</div>` : ""}
    </div>` : "";

  const notes = [];
  if (plan.borrowedFrom) {
    notes.push(`<div class="planner-warning">${icon("alert")} Your event's own course doesn't have units yet, so this plan uses <strong>${esc(plan.borrowedFrom)}</strong> — the same material your event's exam draws from. It'll switch over automatically once the event course has content.</div>`);
  }
  if (plan.mode === "prepared" && plan.sectionSource === "template") {
    notes.push(`<div class="planner-warning">${icon("alert")} No rubric has been entered for ${esc(plan.eventLabel)} yet, so these sections come from a general template. Check them against your event's current guidelines — and once an admin adds the rubric under Admin &gt; Rubrics, rebuilding this plan will use the real one.</div>`);
  }
  if (plan.mode === "roleplay" && plan.kpiTotal && plan.kpiCovered < plan.kpiTotal) {
    notes.push(`<div class="planner-warning">${icon("alert")} This covers the ${plan.kpiCovered} highest-priority indicators out of ${plan.kpiTotal} in ${esc(plan.clusterLabel)}. Add a study day or raise PIs per session to cover more.</div>`);
  }

  const statsHtml = plan.mode === "prepared" ? `
    <div class="planner-summary-stat"><div class="val">${plan.daysUntil}</div><div class="lbl">Days Until Conference</div></div>
    <div class="planner-summary-stat"><div class="val">${plan.sessions.length}</div><div class="lbl">Work Sessions</div></div>
    <div class="planner-summary-stat"><div class="val">${plan.sessions.filter(s => s.kind === "written").length}</div><div class="lbl">Writing Blocks</div></div>
    <div class="planner-summary-stat"><div class="val">${plan.daysPerWeek}/wk</div><div class="lbl">Days Per Week</div></div>
  ` : plan.mode === "exam" ? `
    <div class="planner-summary-stat"><div class="val">${plan.daysUntil}</div><div class="lbl">Days Until Conference</div></div>
    <div class="planner-summary-stat"><div class="val">${plan.sessions.length}</div><div class="lbl">Sessions</div></div>
    <div class="planner-summary-stat"><div class="val">${plan.unitsCovered}</div><div class="lbl">Units Covered</div></div>
    <div class="planner-summary-stat"><div class="val">${plan.sessions.filter(s => s.kind === "review").length}</div><div class="lbl">Practice Exams</div></div>
  ` : `
    <div class="planner-summary-stat"><div class="val">${plan.daysUntil}</div><div class="lbl">Days Until Conference</div></div>
    <div class="planner-summary-stat"><div class="val">${plan.sessions.length}</div><div class="lbl">Sessions</div></div>
    <div class="planner-summary-stat"><div class="val">${plan.kpiCovered}</div><div class="lbl">PIs Covered</div></div>
    <div class="planner-summary-stat"><div class="val">${plan.daysPerWeek}/wk</div><div class="lbl">Days Per Week</div></div>
  `;

  const weeks = [...new Set(plan.sessions.map(s => s.week))];
  const weeksHtml = weeks.map(w => `
    <div class="pl-week-label">Week ${w}</div>
    ${plan.sessions.filter(s => s.week === w).map(s => plannerSessionHtml(plan, s)).join("")}
  `).join("");

  container.innerHTML = `
    <div class="planner-summary">
      <h3>${esc(plan.eventLabel)}</h3>
      <div class="pl-summary-sub">${plan.courseTitle ? `Built from ${esc(plan.courseTitle)}` : "Built from your performance indicators"}</div>
      <div class="planner-summary-grid">${statsHtml}</div>
      <div class="pl-progress-row"><span>${doneCount} of ${plan.sessions.length} sessions done</span><span>${pct}%</span></div>
      <div class="xp-bar-outer" style="margin-bottom:0;"><div class="xp-bar-inner" style="width:${pct}%"></div></div>
      ${notes.join("")}
    </div>
    ${shakyHtml}
    <div class="planner-weeks">${weeksHtml}</div>
  `;
}

// ========================================================================
// ========================= BOOKMARKS ====================================
// ========================================================================

window.toggleLessonBookmark = async function(lessonId) {
  if (!currentUser || !userData || !lessonId) return;
  const current = userData.bookmarkedLessons || [];
  const updated = current.includes(lessonId) ? current.filter(id => id !== lessonId) : [...current, lessonId];

  try {
    await updateDoc(doc(db, "users", currentUser.uid), { bookmarkedLessons: updated });
    userData.bookmarkedLessons = updated;
    if (currentCourseId && !currentUnitKey) openCourse(currentCourseId);
    renderProfileBookmarks();
  } catch (e) {
    console.error("Failed to update bookmark:", e);
  }
};

window.toggleKPIBookmark = async function(kpiId) {
  if (!currentUser || !userData) return;
  const current = userData.bookmarkedKPIs || [];
  const updated = current.includes(kpiId) ? current.filter(id => id !== kpiId) : [...current, kpiId];

  try {
    await updateDoc(doc(db, "users", currentUser.uid), { bookmarkedKPIs: updated });
    userData.bookmarkedKPIs = updated;
    renderKPIList();
    renderProfileBookmarks();
  } catch (e) {
    console.error("Failed to update bookmark:", e);
  }
};

function renderProfileBookmarks() {
  const container = document.getElementById("profileBookmarks");
  if (!container || !userData) return;

  const bookmarkedLessonIds = userData.bookmarkedLessons || [];
  const bookmarkedKPIIds = userData.bookmarkedKPIs || [];

  const lessonRows = bookmarkedLessonIds.map(id => {
    const course = courses.find(c => c.lessons.some(l => l.id === id));
    const lesson = course?.lessons.find(l => l.id === id);
    if (!lesson) return "";
    return `
      <div class="bookmark-row" onclick="openLesson('${course.id}', '${lesson.id}')">
        ${icon(lesson.type === "quiz" ? "quiz" : lesson.type === "article" ? "file" : lesson.type === "activity" ? "pencil" : "play")}
        <span>${stripUnitSuffix(lesson.title)}</span>
        <span class="bookmark-row-sub">${course.title}</span>
      </div>
    `;
  }).join("");

  const kpiRows = bookmarkedKPIIds.map(id => {
    const k = kpis.find(k => k.id === id);
    if (!k) return "";
    return `
      <div class="bookmark-row" onclick="showTab('kpi'); selectKPI('${k.id}')">
        ${icon("bookmarkFilled")}
        <span>${k.title}</span>
        <span class="bookmark-row-sub">${k.cluster}</span>
      </div>
    `;
  }).join("");

  if (!lessonRows && !kpiRows) {
    container.innerHTML = `<div class="admin-empty-state">Bookmark units and performance indicators to find them here.</div>`;
    return;
  }

  container.innerHTML = `
    ${lessonRows ? `<div class="bookmark-group-label">Units</div>${lessonRows}` : ""}
    ${kpiRows ? `<div class="bookmark-group-label">Performance Indicators</div>${kpiRows}` : ""}
  `;
}

// ========================================================================
// ========================= CERTIFICATES =================================
// ========================================================================
// A course counts as complete when every one of its parts — video, article,
// and practice questions across every unit — is marked done. The certificate
// is drawn on a canvas in the browser and downloaded as a PNG, so there's no
// library to load, no server to call, and nothing to store.

function courseIsComplete(course) {
  const active = activeLessons(course);
  if (!active.length) return false;
  const done = userData?.completedLessons || [];
  return active.every(l => done.includes(l.id));
}

function completedCourses() {
  return courses.filter(courseIsComplete);
}

// XP the student actually earned from this course's parts.
function courseXpEarned(course) {
  const done = userData?.completedLessons || [];
  return course.lessons
    .filter(l => done.includes(l.id))
    .reduce((sum, l) => sum + (l.xp || 0), 0);
}

function renderProfileCertificates() {
  const container = document.getElementById("profileCertificates");
  if (!container) return;

  const finished = completedCourses();
  if (!finished.length) {
    container.innerHTML = `<div class="admin-empty-state">Finish every unit in a course and its certificate shows up here.</div>`;
    return;
  }

  container.innerHTML = finished.map(c => `
    <div class="cert-row">
      ${icon("award")}
      <div class="cert-row-info">
        <div class="cert-row-title">${c.title}</div>
        <div class="cert-row-sub">${buildUnits(c).length} units · ${courseXpEarned(c)} XP earned</div>
      </div>
      <button class="admin-btn-sm" onclick="downloadCertificate('${c.id}')">${icon("download")} Download</button>
    </div>
  `).join("");
}

// ---- drawing -------------------------------------------------------------
const CERT_W = 2000;
const CERT_H = 1414;

function certWrap(ctx, text, font, maxWidth) {
  ctx.font = font;
  const words = String(text || "").split(" ");
  const lines = [];
  let line = "";

  words.forEach(word => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  });
  if (line) lines.push(line);
  return lines;
}

function certText(ctx, text, font, color, y, opts = {}) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  if (opts.spacing != null && "letterSpacing" in ctx) ctx.letterSpacing = `${opts.spacing}px`;
  ctx.fillText(text, CERT_W / 2, y);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
}

// The same barn used elsewhere on the site, as a pale watermark.
function certBarn(ctx, cx, cy, size, alpha) {
  const path = new Path2D("M3 21V11l4-3.5L12 4l5 3.5 4 3.5v10Z M10 21v-6.5h4V21 M10 14.5l4 6.5 M14 14.5l-4 6.5");
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = "#0f5f8c";
  ctx.lineWidth = 1.1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(path);
  ctx.restore();
}

async function drawCertificate(canvas, data) {
  const ctx = canvas.getContext("2d");
  canvas.width = CERT_W;
  canvas.height = CERT_H;

  // Canvas won't use a webfont it hasn't been told to load, even when the page
  // is already using it — so ask for every weight/size we're about to draw.
  if (document.fonts && document.fonts.load) {
    try {
      await Promise.all([
        document.fonts.load("900 92px Montserrat"),
        document.fonts.load("800 72px Montserrat"),
        document.fonts.load("700 48px Montserrat"),
        document.fonts.load("600 30px Montserrat"),
        document.fonts.load("700 34px Montserrat")
      ]);
      await document.fonts.ready;
    } catch (e) {
      console.warn("Font preload for the certificate failed; falling back.", e);
    }
  }

  // paper
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, CERT_W, CERT_H);

  // gradient frame
  const frame = ctx.createLinearGradient(0, 0, CERT_W, CERT_H);
  frame.addColorStop(0, "#0a1a2b");
  frame.addColorStop(0.5, "#167db5");
  frame.addColorStop(1, "#38bdf8");
  ctx.fillStyle = frame;
  ctx.fillRect(0, 0, CERT_W, CERT_H);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(26, 26, CERT_W - 52, CERT_H - 52);

  // hairline inner rule
  ctx.strokeStyle = "rgba(22,125,181,.35)";
  ctx.lineWidth = 2;
  ctx.strokeRect(58, 58, CERT_W - 116, CERT_H - 116);

  certBarn(ctx, CERT_W / 2, 880, 620, 0.05);

  let y = 190;

  certText(ctx, "FARM4GLASS", "800 34px Montserrat, sans-serif", "#167db5", y, { spacing: 14 });
  y += 118;

  certText(ctx, "Certificate of Completion", "900 78px Montserrat, sans-serif", "#0a1a2b", y);
  y += 60;

  ctx.strokeStyle = "#167db5";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(CERT_W / 2 - 90, y);
  ctx.lineTo(CERT_W / 2 + 90, y);
  ctx.stroke();
  y += 108;

  certText(ctx, "This certifies that", "600 30px Montserrat, sans-serif", "#4a6c8c", y);
  y += 100;

  certWrap(ctx, data.name, "900 92px Montserrat, sans-serif", CERT_W - 420).slice(0, 2).forEach(line => {
    certText(ctx, line, "900 92px Montserrat, sans-serif", "#0a1a2b", y);
    y += 100;
  });
  y += 34;

  certText(ctx, "has completed every unit of", "600 30px Montserrat, sans-serif", "#4a6c8c", y);
  y += 88;

  certWrap(ctx, data.courseTitle, "700 56px Montserrat, sans-serif", CERT_W - 420).slice(0, 2).forEach(line => {
    certText(ctx, line, "700 56px Montserrat, sans-serif", "#167db5", y);
    y += 72;
  });

  // stats strip
  const statsY = CERT_H - 300;
  const cols = [
    { label: "UNITS COMPLETED", value: String(data.unitCount) },
    { label: "XP EARNED", value: data.xp.toLocaleString() },
    { label: "COMPLETED", value: data.date }
  ];
  const colW = (CERT_W - 520) / cols.length;

  cols.forEach((col, i) => {
    const cx = 260 + colW * i + colW / 2;
    ctx.textAlign = "center";
    ctx.font = "700 44px Montserrat, sans-serif";
    ctx.fillStyle = "#0a1a2b";
    ctx.fillText(col.value, cx, statsY);
    ctx.font = "700 22px Montserrat, sans-serif";
    ctx.fillStyle = "#4a6c8c";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "5px";
    ctx.fillText(col.label, cx, statsY + 44);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

    if (i < cols.length - 1) {
      ctx.strokeStyle = "rgba(22,125,181,.25)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(260 + colW * (i + 1), statsY - 40);
      ctx.lineTo(260 + colW * (i + 1), statsY + 54);
      ctx.stroke();
    }
  });

  certText(ctx, "Farm4Glass · farm4glass.com", "600 26px Montserrat, sans-serif", "#4a6c8c", CERT_H - 148);
  certText(ctx, "Farm4Glass is not endorsed by or affiliated with DECA Inc.", "600 20px Montserrat, sans-serif", "#8aa4bc", CERT_H - 104);
}

window.downloadCertificate = async function(courseId) {
  const course = courses.find(c => c.id === courseId);
  if (!course) return;
  if (!courseIsComplete(course)) {
    return alert("Finish every unit in this course first — then the certificate unlocks.");
  }

  try {
    const canvas = document.createElement("canvas");
    await drawCertificate(canvas, {
      name: userData?.displayName || "DECA Student",
      courseTitle: course.title,
      unitCount: buildUnits(course).length,
      xp: courseXpEarned(course),
      date: new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })
    });

    canvas.toBlob(blob => {
      if (!blob) return alert("Couldn't build the certificate image — check the console.");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Farm4Glass — ${course.title} Certificate.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }, "image/png");

    f4gNotice("Certificate downloaded", `${esc(course.title)} — nice work finishing it.`);
  } catch (e) {
    console.error("Certificate failed:", e);
    alert("Couldn't build the certificate — check the browser console for the error.");
  }
};

// ========================================================================
// ========================= ADMIN: MEMBERS ===============================
// ========================================================================
// Every field here was typed by a student, so every one goes through esc().
// This table runs with admin privileges — it's the one place an unescaped
// name would do the most damage.

async function renderAdminMembersSection() {
  const body = document.getElementById("adminSubtabBody");
  if (!body) return;
  body.innerHTML = `<div class="admin-empty-state">Loading members...</div>`;

  try {
    const snap = await getDocs(collection(db, "users"));
    const members = [];
    snap.forEach(d => members.push({ id: d.id, ...d.data() }));
    members.sort((a, b) => (b.xp || 0) - (a.xp || 0));
    adminMembersCache = new Map(members.map(m => [m.id, m]));

    body.innerHTML = `
      <div class="admin-panel-body">
        <h3 style="margin-bottom:16px;">${members.length} Members</h3>
        <div id="adminMemberActivity"></div>
        <div class="admin-seed-banner">
          <div>Hiding a member from the leaderboard keeps all their data and progress intact — it just skips them when the rankings are built. They can still be un-hidden any time.</div>
        </div>
        <div class="admin-seed-banner">
          <div>The leaderboard reads its own collection so students can't see each other's emails. <strong>Rebuild</strong> copies every member into it — run it once after deploying this update, and any time rankings look out of date.</div>
          <button class="admin-btn-sm" onclick="adminRebuildLeaderboard()">Rebuild leaderboard</button>
        </div>
        <div class="admin-members-table">
          <div class="admin-members-row admin-members-head">
            <span>Name</span><span>Email</span><span>Chapter</span><span>Association</span><span>XP</span><span>Leaderboard</span>
          </div>
          ${members.map(m => {
            const hidden = !!m.hiddenFromLeaderboard;
            return `
            <div class="admin-members-row">
              <span>${esc(m.displayName || "DECA Student")}</span>
              <span>${esc(m.email || "—")}</span>
              <span>${esc(m.chapter || "—")}</span>
              <span>${esc(m.association || "—")}</span>
              <span>${Number(m.xp) || 0}</span>
              <span><button class="admin-btn-sm ghost" onclick="adminShowMemberActivity('${esc(m.id)}')">Activity</button> <button class="admin-btn-sm ${hidden ? "ghost" : "danger"}" onclick="adminToggleLeaderboardVisibility('${esc(m.id)}', ${hidden})">
                ${hidden ? "Unhide" : "Hide"}
              </button></span>
            </div>
          `;
          }).join("")}
        </div>
      </div>
    `;
  } catch (e) {
    console.error("Failed to load members:", e);
    body.innerHTML = `<div class="admin-empty-state">${icon("alert")} Couldn't load members — check Firestore rules allow the admin account to read the "users" collection.</div>`;
  }
}

window.adminToggleLeaderboardVisibility = async function(uid, currentlyHidden) {
  if (!isAdmin(currentUser)) return;
  try {
    await updateDoc(doc(db, "users", uid), { hiddenFromLeaderboard: !currentlyHidden });
    adminAudit(currentlyHidden ? "unhide_member" : "hide_member", { uid, name: adminMembersCache.get(uid)?.displayName || "" });
    const m = adminMembersCache.get(uid);
    if (m) {
      m.hiddenFromLeaderboard = !currentlyHidden;
      await setDoc(doc(db, "leaderboard", uid), leaderboardEntryFor(m, uid));
    } else {
      await setDoc(doc(db, "leaderboard", uid), { hidden: !currentlyHidden }, { merge: true });
    }
    renderAdminMembersSection();
    if (document.getElementById("leaderboard")?.classList.contains("active")) renderLeaderboard();
  } catch (e) {
    console.error("Failed to update leaderboard visibility:", e);
    alert("Couldn't update that — check the console.");
  }
};

// Copies every user into the public leaderboard projection. Safe to run any
// number of times — each entry is overwritten from the user doc.
window.adminRebuildLeaderboard = async function() {
  if (!isAdmin(currentUser)) return;
  if (!confirm("Copy every member into the leaderboard? This only writes rankings data — names, chapters, XP, streaks, and lesson counts. No emails.")) return;
  try {
    const snap = await getDocs(collection(db, "users"));
    let n = 0;
    for (const d of snap.docs) {
      await setDoc(doc(db, "leaderboard", d.id), leaderboardEntryFor(d.data(), d.id));
      n++;
    }
    f4gNotice("Leaderboard rebuilt", `${n} members copied.`);
    adminAudit("rebuild_leaderboard", { name: `${n} members` });
    if (document.getElementById("leaderboard")?.classList.contains("active")) renderLeaderboard();
  } catch (e) {
    console.error("Leaderboard rebuild failed:", e);
    alert("Rebuild failed — check the console. If it's a permissions error, the new Firestore rules aren't published yet, or the admin account isn't matching.");
  }
};

// ========================= ADMIN: PARTNERS =========================
function renderAdminPartnersSection() {
  const body = document.getElementById("adminSubtabBody");
  if (!body) return;

  const editing = adminEditingPartnerId ? partners.find(p => p.id === adminEditingPartnerId) : null;

  const listHtml = partners.map(p => `
    <div class="admin-lesson-block">
      <div class="admin-lesson-head">
        <h4>${esc(p.name)}</h4>
        <div style="display:flex;gap:8px;">
          <button class="admin-btn-sm ghost" onclick="adminEditPartner('${esc(p.id)}')">Edit</button>
          <button class="admin-btn-sm danger" onclick="adminDeletePartner('${esc(p.id)}')">${icon("trash")} Delete</button>
        </div>
      </div>
        <div style="font-size:12px;color:var(--muted);">${p.type ? esc(p.type.charAt(0).toUpperCase() + p.type.slice(1)) + " · " : ""}Code: ${esc(p.accessCode)} · ${(p.advisorEmails || []).length} advisor(s)</div>
    </div>
  `).join("") || `<div class="admin-empty-state">No partners yet.</div>`;

  body.innerHTML = `
    <div class="admin-seed-banner">
      <div>Share the access code with chapter officers — students enter it on their Profile tab. Advisor emails must match the Google account they sign in with, and get the Advisor Dashboard nav button.</div>
    </div>
    <div class="admin-layout">
      <div class="admin-course-list">${listHtml}</div>
      <div class="admin-panel-body">
        <h3 style="margin-bottom:16px;">${editing ? "Edit Partner" : "Add a Partner"}</h3>
        <div class="admin-kpi-form">
          <input type="text" id="partner-name" placeholder="Chapter/association name" value="${editing ? esc(editing.name) : ""}">
                    <select id="partner-type">
            <option value="chapter" ${!editing || editing.type === "chapter" ? "selected" : ""}>Chapter</option>
            <option value="district" ${editing && editing.type === "district" ? "selected" : ""}>District</option>
            <option value="association" ${editing && editing.type === "association" ? "selected" : ""}>Association</option>
          </select>
          <input type="text" id="partner-code" placeholder="Access code (e.g. NORCAL2026)" value="${editing ? esc(editing.accessCode) : ""}">
          <textarea id="partner-advisors" rows="3" placeholder="Advisor emails, one per line">${editing ? esc((editing.advisorEmails || []).join("\n")) : ""}</textarea>
          <div style="display:flex;gap:10px;">
            <button class="admin-btn-sm" onclick="adminSavePartner()">${editing ? "Save Changes" : "Add Partner"}</button>
            ${editing ? `<button class="admin-btn-sm ghost" onclick="adminCancelEditPartner()">Cancel</button>` : ""}
          </div>
        </div>
      </div>
    </div>
  `;
}

window.adminEditPartner = function(id) { adminEditingPartnerId = id; renderAdminPartnersSection(); };
window.adminCancelEditPartner = function() { adminEditingPartnerId = null; renderAdminPartnersSection(); };

window.adminSavePartner = async function() {
  const name = document.getElementById("partner-name").value.trim();
  const type = document.getElementById("partner-type").value;
  const accessCode = document.getElementById("partner-code").value.trim().toUpperCase();
  const advisorEmails = document.getElementById("partner-advisors").value
    .split("\n").map(s => s.trim()).filter(Boolean);

  if (!name || !accessCode) return alert("Please enter a name and an access code.");

  const id = adminEditingPartnerId || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || `partner-${Date.now()}`;
  const partnerDoc = { id, name, type, accessCode, advisorEmails };

  try {
    await setDoc(doc(db, "partners", id), partnerDoc);
    const idx = partners.findIndex(p => p.id === id);
    if (idx >= 0) partners[idx] = partnerDoc; else partners.push(partnerDoc);
    adminEditingPartnerId = null;
    renderAdminPartnersSection();
    document.getElementById("nav-advisor")?.classList.toggle("hidden", !isAdvisor(currentUser));
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
};

window.adminDeletePartner = async function(id) {
  if (!confirm("Delete this partner? Students who redeemed its code keep their partnerId, but it will no longer match anything.")) return;
  try {
    await deleteDoc(doc(db, "partners", id));
    partners = partners.filter(p => p.id !== id);
    renderAdminPartnersSection();
  } catch (e) {
    console.error(e);
    alert("Couldn't delete — check the console.");
  }
};

// ========================= ADVISOR DASHBOARD =========================
// Same rule as the admin Members table: student text is escaped, always.
async function renderAdvisorDashboard() {
  const container = document.getElementById("advisorContent");
  if (!container) return;
  const partner = advisorPartner(currentUser);
  if (!partner) {
    container.innerHTML = `<div class="admin-empty-state">You're not linked as an advisor to a chapter yet.</div>`;
    return;
  }

  container.innerHTML = `<div class="lb-loading">Loading ${esc(partner.name)}...</div>`;

  try {
    const snap = await getDocs(query(collection(db, "users"), where("partnerId", "==", partner.id)));
    const members = [];
    snap.forEach(d => members.push({ id: d.id, ...d.data() }));
    members.sort((a, b) => (b.xp || 0) - (a.xp || 0));

    container.innerHTML = `
      <div class="stats-grid" style="margin-bottom:24px;">
        <div class="stat-card"><div class="stat-value">${members.length}</div><div class="stat-label">Members</div></div>
        <div class="stat-card"><div class="stat-value">${members.reduce((s, m) => s + (Number(m.xp) || 0), 0).toLocaleString()}</div><div class="stat-label">Total XP</div></div>
        <div class="stat-card"><div class="stat-value">${members.filter(m => m.streak > 0).length}</div><div class="stat-label">Active Streaks</div></div>
        <div class="stat-card"><div class="stat-value">${members.reduce((s, m) => s + (m.completedLessons?.length || 0), 0)}</div><div class="stat-label">Lessons Completed</div></div>
      </div>
      <div class="admin-members-table">
        <div class="admin-members-row admin-members-head">
          <span>Name</span><span>Email</span><span>XP</span><span>Streak</span><span>Lessons</span><span>Chapter</span>
        </div>
        ${members.map(m => `
          <div class="admin-members-row">
            <span>${esc(m.displayName || "DECA Student")}</span>
            <span>${esc(m.email || "—")}</span>
            <span>${Number(m.xp) || 0}</span>
            <span>${Number(m.streak) || 0}</span>
            <span>${m.completedLessons?.length || 0}</span>
            <span>${esc(m.chapter || "—")}</span>
          </div>
        `).join("") || `<div class="admin-empty-state">No members have redeemed this chapter's code yet.</div>`}
      </div>
    `;
  } catch (e) {
    console.error("Failed to load advisor dashboard:", e);
    container.innerHTML = `<div class="admin-empty-state">Couldn't load your chapter's members — check Firestore rules allow reading "users" where partnerId matches.</div>`;
  }
}

// ========================================================================
// ========================= CALENDAR ======================================
// ========================================================================
// Events carry a start date and an optional end date, a free-text type, and
// an optional link. Older docs only had { date, type } — eventStart/eventEnd
// read through to those, so nothing already in Firestore needs migrating.
async function loadCalendarEvents() {
  try {
    const snap = await getDocs(collection(db, "calendarEvents"));
    calendarEvents = snap.docs.map(d => d.data());
    calendarEventsLoaded = true;
    if (document.getElementById("calendar")?.classList.contains("active")) renderCalendarList();
    if (adminActiveSubTab === "calendar" && document.getElementById("admin")?.classList.contains("active")) renderAdminCalendarSection();
  } catch (e) {
    console.error("Failed to load calendar events:", e);
    calendarEventsLoaded = true;
  }
}

// ---- shared helpers ------------------------------------------------------

// Old events stored a single "date". Read through it so they keep working.
function eventStart(e) {
  return e.startDate || e.date || "";
}
function eventEnd(e) {
  return e.endDate || eventStart(e);
}
function eventIsMultiDay(e) {
  const s = eventStart(e), en = eventEnd(e);
  return !!(s && en && en > s);
}

// Type is free text now. The two original values keep their own colours; a
// custom type falls back to a neutral pill so the calendar doesn't turn into
// a rainbow as admins invent categories.
const CALENDAR_BUILT_IN_TYPES = ["Conference", "Deadline"];
function eventTypeLabel(e) {
  const raw = String(e.type || "").trim();
  if (!raw) return "Event";
  const lower = raw.toLowerCase();
  if (lower === "conference") return "Conference";
  if (lower === "deadline") return "Deadline";
  return raw;
}
function eventTypeSlug(e) {
  const lower = String(e.type || "").trim().toLowerCase();
  if (lower === "conference") return "conference";
  if (lower === "deadline") return "deadline";
  return "custom";
}
// Every type an admin has actually used, so the next one autocompletes
// instead of drifting into "Comp" / "Competition" / "competition".
function knownEventTypes() {
  const used = calendarEvents.map(eventTypeLabel).filter(Boolean);
  return [...new Set([...CALENDAR_BUILT_IN_TYPES, ...used])].sort();
}

// Escapes text before it goes into innerHTML. Use this for ANY value that
// came from the database or a form — especially anything a student typed.
function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
// Only real http(s) links become buttons — no javascript: URLs in an href.
function safeUrl(u) {
  const raw = String(u || "").trim();
  return /^https?:\/\//i.test(raw) ? raw : "";
}

function fmtDay(iso) {
  return new Date(iso + "T00:00:00").getDate();
}
function fmtMonth(iso) {
  return new Date(iso + "T00:00:00").toLocaleDateString(undefined, { month: "short" });
}
function sameMonth(a, b) {
  return a.slice(0, 7) === b.slice(0, 7);
}
// "Mar 12", "Mar 12–14", or "Mar 30 – Apr 2"
function eventDateRangeLabel(e) {
  const s = eventStart(e), en = eventEnd(e);
  if (!s) return "";
  if (!eventIsMultiDay(e)) return `${fmtMonth(s)} ${fmtDay(s)}`;
  if (sameMonth(s, en)) return `${fmtMonth(s)} ${fmtDay(s)}–${fmtDay(en)}`;
  return `${fmtMonth(s)} ${fmtDay(s)} – ${fmtMonth(en)} ${fmtDay(en)}`;
}

// ---- student-facing list -------------------------------------------------

function renderCalendarList() {
  const container = document.getElementById("calendarContent");
  if (!container) return;
  if (!calendarEventsLoaded) {
    container.innerHTML = `<div class="admin-empty-state">Loading calendar...</div>`;
    return;
  }

  const myAssociation = userData?.association || "";
  const today = new Date().toISOString().slice(0, 10);
  const relevant = calendarEvents.filter(e => !e.association || e.association === myAssociation);

  // A conference that started yesterday and runs through Saturday is still
  // upcoming, not past — sort on the END date so multi-day events don't
  // disappear the morning after they begin.
  const upcoming = relevant
    .filter(e => eventEnd(e) >= today)
    .sort((a, b) => eventStart(a).localeCompare(eventStart(b)));
  const past = relevant
    .filter(e => eventEnd(e) < today)
    .sort((a, b) => eventEnd(b).localeCompare(eventEnd(a)));

  const renderEvent = (e) => {
    const s = eventStart(e);
    const en = eventEnd(e);
    const multi = eventIsMultiDay(e);
    const slug = eventTypeSlug(e);
    const link = safeUrl(e.link);
    const happeningNow = s <= today && en >= today;

    const dateBlock = multi
      ? `<div class="ced-month">${esc(fmtMonth(s))}</div>
         <div class="ced-day ced-day-range">${fmtDay(s)}–${sameMonth(s, en) ? fmtDay(en) : ""}</div>
         ${sameMonth(s, en) ? "" : `<div class="ced-through">${esc(fmtMonth(en))} ${fmtDay(en)}</div>`}`
      : `<div class="ced-month">${esc(fmtMonth(s))}</div>
         <div class="ced-day">${fmtDay(s)}</div>`;

    return `
      <div class="calendar-event-card ${slug}">
        <div class="calendar-event-date">${dateBlock}</div>
        <div class="calendar-event-info">
          <div class="calendar-event-title">${esc(e.title)}</div>
          <div class="calendar-event-meta">
            <span class="calendar-event-type ${slug}">${esc(eventTypeLabel(e))}</span>
            ${multi ? `<span>${esc(eventDateRangeLabel(e))}</span>` : ""}
            ${happeningNow ? `<span class="calendar-event-now">Happening now</span>` : ""}
            ${e.association ? `<span>${esc(e.association)}</span>` : `<span>All associations</span>`}
          </div>
          ${e.description ? `<div class="calendar-event-desc">${esc(e.description)}</div>` : ""}
          ${link ? `<a class="calendar-event-link" href="${esc(link)}" target="_blank" rel="noopener">${icon("external")} Learn more</a>` : ""}
        </div>
      </div>
    `;
  };

  container.innerHTML = `
    ${!userData?.association ? `<div class="planner-warning">${icon("alert")} Set your DECA association on your Profile to filter this calendar to events relevant to you.</div>` : ""}
    <h2 class="section-title" style="margin-top:20px;">Upcoming</h2>
    ${upcoming.length ? upcoming.map(renderEvent).join("") : `<div class="admin-empty-state">No upcoming events yet — check back soon.</div>`}
    ${past.length ? `
      <h2 class="section-title" style="margin-top:28px;">Past</h2>
      ${past.slice(0, 10).map(renderEvent).join("")}
    ` : ""}
  `;
}

// ---- admin ---------------------------------------------------------------

function renderAdminCalendarSection() {
  const body = document.getElementById("adminSubtabBody");
  if (!body) return;
  const editing = adminEditingEventId ? calendarEvents.find(e => e.id === adminEditingEventId) : null;
  const sorted = [...calendarEvents].sort((a, b) => eventStart(a).localeCompare(eventStart(b)));

  const listHtml = sorted.map(e => `
    <div class="admin-lesson-block">
      <div class="admin-lesson-head">
        <h4>${esc(e.title)} <span style="font-weight:600;color:var(--muted);font-size:12px;">— ${esc(eventDateRangeLabel(e))}</span></h4>
        <div style="display:flex;gap:8px;">
          <button class="admin-btn-sm ghost" onclick="adminEditEvent('${esc(e.id)}')">Edit</button>
          <button class="admin-btn-sm danger" onclick="adminDeleteEvent('${esc(e.id)}')">${icon("trash")} Delete</button>
        </div>
      </div>
      <div style="font-size:12px;color:var(--muted);">
        ${esc(eventTypeLabel(e))} · ${esc(e.association || "All associations")}${safeUrl(e.link) ? " · has link" : ""}
      </div>
    </div>
  `).join("") || `<div class="admin-empty-state">No calendar events yet.</div>`;

  const typeOptions = knownEventTypes().map(t => `<option value="${esc(t)}"></option>`).join("");

  body.innerHTML = `
    <datalist id="eventTypeList">${typeOptions}</datalist>
    <div class="admin-layout">
      <div class="admin-course-list">${listHtml}</div>
      <div class="admin-panel-body">
        <h3 style="margin-bottom:16px;">${editing ? "Edit Event" : "Add a New Event"}</h3>
        <div class="admin-kpi-form">
          <input type="text" id="event-title" placeholder="Event title (e.g. NorCal CDC Registration Deadline)" value="${editing ? esc(editing.title) : ""}">

          <div class="admin-field-row">
            <label class="admin-inline-label">Starts
              <input type="date" id="event-start" value="${editing ? esc(eventStart(editing)) : ""}">
            </label>
            <label class="admin-inline-label">Ends <span class="admin-optional">optional</span>
              <input type="date" id="event-end" value="${editing && editing.endDate ? esc(editing.endDate) : ""}">
            </label>
          </div>
          <div class="admin-field-hint">Leave the end date blank for a single-day event.</div>

          <input type="text" id="event-type" list="eventTypeList" placeholder="Type (Conference, Deadline, or type your own)" value="${editing ? esc(eventTypeLabel(editing)) : "Conference"}">
          <div class="admin-field-hint">Pick from the list where you can — reusing a type keeps its colour and grouping consistent.</div>

          <input type="text" id="event-association" list="associationList" placeholder="Association (leave blank for all)" value="${editing ? esc(editing.association || "") : ""}">
          <input type="url" id="event-link" placeholder="Link for more info (optional — must start with https://)" value="${editing ? esc(editing.link || "") : ""}">
          <textarea id="event-desc" rows="2" placeholder="Description (optional)">${editing ? esc(editing.description || "") : ""}</textarea>

          <div style="display:flex;gap:10px;">
            <button class="admin-btn-sm" onclick="adminSaveEvent()">${editing ? "Save Changes" : "Add Event"}</button>
            ${editing ? `<button class="admin-btn-sm ghost" onclick="adminCancelEditEvent()">Cancel</button>` : ""}
          </div>
        </div>
      </div>
    </div>
  `;
}

window.adminEditEvent = function(id) {
  adminEditingEventId = id;
  renderAdminCalendarSection();
};

window.adminCancelEditEvent = function() {
  adminEditingEventId = null;
  renderAdminCalendarSection();
};

window.adminSaveEvent = async function() {
  const title = document.getElementById("event-title").value.trim();
  const startDate = document.getElementById("event-start").value;
  const endDateRaw = document.getElementById("event-end").value;
  const type = document.getElementById("event-type").value.trim() || "Event";
  const association = document.getElementById("event-association").value.trim();
  const linkRaw = document.getElementById("event-link").value.trim();
  const description = document.getElementById("event-desc").value.trim();

  if (!title || !startDate) return alert("Please fill in at least a title and a start date.");
  if (endDateRaw && endDateRaw < startDate) {
    return alert("The end date is before the start date — swap them or clear the end date.");
  }
  if (linkRaw && !safeUrl(linkRaw)) {
    return alert("The link needs to start with https:// (or http://) so it opens correctly.");
  }

  const endDate = endDateRaw || null;
  const id = adminEditingEventId || `event-${Date.now()}`;
  const eventDoc = {
    id, title, startDate, endDate, type, association, description,
    link: linkRaw,
    // Kept in sync so anything still reading the old field — and any event
    // saved before this change — stays consistent.
    date: startDate
  };

  try {
    await setDoc(doc(db, "calendarEvents", id), eventDoc);
    const idx = calendarEvents.findIndex(e => e.id === id);
    if (idx >= 0) calendarEvents[idx] = eventDoc; else calendarEvents.push(eventDoc);
    adminEditingEventId = null;
    renderAdminCalendarSection();
    if (document.getElementById("calendar")) renderCalendarList();
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
};

window.adminDeleteEvent = async function(id) {
  if (!confirm("Delete this calendar event?")) return;
  try {
    await deleteDoc(doc(db, "calendarEvents", id));
    calendarEvents = calendarEvents.filter(e => e.id !== id);
    renderAdminCalendarSection();
    if (document.getElementById("calendar")) renderCalendarList();
  } catch (e) {
    console.error(e);
    alert("Couldn't delete — check the console.");
  }
};

// ========================================================================
// ========================= BLOG ==========================================
// ========================================================================

async function loadBlogs() {
  try {
    const snap = await getDocs(collection(db, "blogs"));
    blogs = snap.docs.map(d => d.data()).sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    blogsLoaded = true;
    if (document.getElementById("blog")?.classList.contains("active")) renderBlogList();
    if (adminActiveSubTab === "blog" && document.getElementById("admin")?.classList.contains("active")) renderAdminBlogSection();
  } catch (e) {
    console.error("Failed to load blogs:", e);
    blogsLoaded = true;
  }
}

function youtubeEmbedId(url) {
  if (!url) return null;
  if (url.includes("v=")) return url.split("v=")[1].split("&")[0];
  if (url.includes("youtu.be/")) return url.split("youtu.be/")[1].split("?")[0];
  return null;
}

// Admins usually paste a link to the PAGE an image sits on, not the image
// itself — a Drive "share" link or a Dropbox preview page. Those return HTML,
// not an image, so the <img> silently fails. Rewrite the common ones into
// direct-file URLs. Anything already ending in a real image extension is left
// alone.
function blogImageUrl(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";

  const drive = raw.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([A-Za-z0-9_-]{20,})/);
  if (drive) return `https://drive.google.com/thumbnail?id=${drive[1]}&sz=w1200`;

  if (raw.includes("dropbox.com")) return raw.replace(/[?&]dl=0/, "").replace("www.dropbox.com", "dl.dropboxusercontent.com");

  return raw;
}

// Short teaser for the card. Collapses whitespace and cuts on a word boundary.
function blogPreview(text, max = 220) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 40 ? cut.slice(0, lastSpace) : cut) + "…";
}

// Full body: blank lines become paragraphs, single newlines become breaks.
// Text is escaped first, so a post can never carry markup or script.
function blogBodyHtml(text) {
  return String(text || "")
    .split(/\n\s*\n/)
    .map(p => p.trim())
    .filter(Boolean)
    .map(p => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function renderBlogList() {
  const container = document.getElementById("blogContent");
  if (!container) return;

  if (!blogsLoaded) {
    container.innerHTML = `<div class="admin-empty-state">Loading posts...</div>`;
    return;
  }
  if (!blogs.length) {
    container.innerHTML = `<div class="admin-empty-state">No posts yet — check back soon!</div>`;
    return;
  }

  container.innerHTML = `
    <div class="blog-grid">
      ${blogs.map(post => {
        const cover = blogImageUrl(post.coverImage);
        return `
          <article class="blog-card">
            ${cover ? `<img class="blog-cover" src="${esc(cover)}" alt="${esc(post.title)}" onerror="this.style.display='none'">` : ""}
            <div class="blog-card-body">
              <div class="blog-meta">${esc(post.authorName || "Farm4Glass Team")} · ${post.createdAt ? new Date(post.createdAt).toLocaleDateString() : ""}</div>
              <h3>${esc(post.title)}</h3>
              <p>${esc(blogPreview(post.body))}</p>
              <button class="admin-btn-sm" style="margin-top:12px;" onclick="openBlogPost('${esc(post.id)}')">Read More →</button>
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;
}

// Full post, rendered in place of the grid inside the Blog tab.
window.openBlogPost = function(id) {
  const post = blogs.find(b => b.id === id);
  if (!post) return;

  const container = document.getElementById("blogContent");
  if (!container) return;

  const cover = blogImageUrl(post.coverImage);
  const ytId = youtubeEmbedId(post.videoUrl);
  const reelLink = safeUrl(post.videoUrl);

  container.innerHTML = `
    <div class="blog-post-view">
      <div class="lv-back" onclick="closeBlogPost()">← Back to Blog</div>
      ${cover ? `<img class="blog-cover" src="${esc(cover)}" alt="${esc(post.title)}" style="width:100%;border-radius:14px;margin-bottom:20px;" onerror="this.style.display='none'">` : ""}
      <h1 style="margin-bottom:8px;">${esc(post.title)}</h1>
      <div class="blog-meta" style="margin-bottom:24px;">${esc(post.authorName || "Farm4Glass Team")} · ${post.createdAt ? new Date(post.createdAt).toLocaleDateString() : ""}</div>
      <div class="blog-post-body">${blogBodyHtml(post.body)}</div>
      ${ytId ? `<div class="blog-video" style="margin-top:24px;"><iframe src="https://www.youtube.com/embed/${esc(ytId)}" allowfullscreen></iframe></div>` : ""}
      ${reelLink && !ytId ? `<a class="blog-reel-link" href="${esc(reelLink)}" target="_blank" rel="noopener">${icon("play")} Watch Reel ↗</a>` : ""}
    </div>
  `;
  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.closeBlogPost = function() {
  renderBlogList();
};

function renderAdminBlogSection() {
  const body = document.getElementById("adminSubtabBody");
  if (!body) return;

  const editing = adminEditingBlogId ? blogs.find(b => b.id === adminEditingBlogId) : null;

  const listHtml = blogs.map(post => `
    <div class="admin-lesson-block">
      <div class="admin-lesson-head">
        <h4>${esc(post.title)}</h4>
        <div style="display:flex;gap:8px;">
          <button class="admin-btn-sm ghost" onclick="adminEditBlog('${esc(post.id)}')">Edit</button>
          <button class="admin-btn-sm danger" onclick="adminDeleteBlog('${esc(post.id)}')">${icon("trash")} Delete</button>
        </div>
      </div>
      <div style="font-size:12px;color:var(--muted);">${esc(post.authorName || "Farm4Glass Team")}</div>
    </div>
  `).join("") || `<div class="admin-empty-state">No posts yet.</div>`;

  body.innerHTML = `
    <div class="admin-layout">
      <div class="admin-course-list">${listHtml}</div>
      <div class="admin-panel-body">
        <h3 style="margin-bottom:16px;">${editing ? "Edit Post" : "Write a New Post"}</h3>
        <div class="admin-kpi-form">
          <input type="text" id="blog-title" placeholder="Post title" value="${editing ? esc(editing.title) : ""}">
          <input type="text" id="blog-author" placeholder="Author name" value="${editing ? esc(editing.authorName || "") : ""}">
          <input type="text" id="blog-cover" placeholder="Cover image URL (optional)" value="${editing ? esc(editing.coverImage || "") : ""}">
          <input type="text" id="blog-video" placeholder="Video/Reel URL (optional — YouTube embeds, others link out)" value="${editing ? esc(editing.videoUrl || "") : ""}">
          <textarea id="blog-body" rows="5" placeholder="Post content">${editing ? esc(editing.body) : ""}</textarea>
          <div style="display:flex;gap:10px;">
            <button class="admin-btn-sm" onclick="adminSaveBlog()">${editing ? "Save Changes" : "Publish Post"}</button>
            ${editing ? `<button class="admin-btn-sm ghost" onclick="adminCancelEditBlog()">Cancel</button>` : ""}
          </div>
        </div>
      </div>
    </div>
  `;
}

window.adminEditBlog = function(id) {
  adminEditingBlogId = id;
  renderAdminBlogSection();
};

window.adminCancelEditBlog = function() {
  adminEditingBlogId = null;
  renderAdminBlogSection();
};

window.adminSaveBlog = async function() {
  const title = document.getElementById("blog-title").value.trim();
  const authorName = document.getElementById("blog-author").value.trim();
  const coverImage = document.getElementById("blog-cover").value.trim();
  const videoUrl = document.getElementById("blog-video").value.trim();
  const bodyText = document.getElementById("blog-body").value.trim();

  if (!title || !bodyText) return alert("Please fill in at least a title and post content.");

  const editing = adminEditingBlogId ? blogs.find(b => b.id === adminEditingBlogId) : null;
  const id = adminEditingBlogId || `blog-${Date.now()}`;
  const postDoc = {
    id, title, authorName, coverImage, videoUrl, body: bodyText,
    createdAt: editing ? editing.createdAt : new Date().toISOString()
  };

  try {
    await setDoc(doc(db, "blogs", id), postDoc);
    const idx = blogs.findIndex(b => b.id === id);
    if (idx >= 0) blogs[idx] = postDoc; else blogs.unshift(postDoc);
    adminEditingBlogId = null;
    renderAdminBlogSection();
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
};

window.adminDeleteBlog = async function(id) {
  if (!confirm("Delete this post?")) return;
  try {
    await deleteDoc(doc(db, "blogs", id));
    blogs = blogs.filter(b => b.id !== id);
    renderAdminBlogSection();
  } catch (e) {
    console.error(e);
    alert("Couldn't delete — check the console.");
  }
};

// ========================================================================
// ========================= PRACTICE EXAMS ===============================
// ========================================================================
// A full timed exam pooled from every practice question already entered for a
// course's units (via the admin Courses editor).

window.openExamSetup = function(courseId) {
  const course = courses.find(c => c.id === courseId);
  if (!course) return;

  currentUnitKey = null;

  const pool = course.lessons
    .filter(l => l.type === "quiz" && !l.comingSoon)
    .flatMap(l => (l.questions || []).map(q => ({ ...q, sourceTitle: stripUnitSuffix(l.title) })));

  const maxQ = pool.length;
  const container = document.getElementById("lessonViewContent");
  showTab("lessonView");
  container.innerHTML = `
    <div class="exam-setup-wrap">
      <div class="lv-back" onclick="openCourse('${course.id}')">← ${course.title}</div>
      <div class="exam-setup-card">
        <h2>${icon("timer")} Practice Exam Setup</h2>
        <p class="page-sub">${maxQ} practice questions are available across every unit in this course.</p>
        <div class="form-group">
          <label>Number of Questions</label>
          <select id="exam-count">
            ${[...new Set([25, 50, 75, 100].filter(n => n < maxQ).concat(maxQ))].map(n =>
              `<option value="${n}" ${n === maxQ ? "selected" : ""}>${n} questions${n === maxQ ? " (all available)" : ""}</option>`
            ).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Time Limit (minutes)</label>
          <input type="number" id="exam-minutes" min="5" max="180" value="${Math.max(10, Math.round(maxQ * 0.75))}">
        </div>
        <button class="btn-primary" onclick="startPracticeExam('${course.id}')">Start Exam →</button>
      </div>
    </div>
  `;
};

window.startPracticeExam = function(courseId) {
  const course = courses.find(c => c.id === courseId);
  if (!course) return;

  const count = Number(document.getElementById("exam-count").value);
  const minutes = Number(document.getElementById("exam-minutes").value) || 30;

  const pool = course.lessons
    .filter(l => l.type === "quiz")
    .flatMap(l => (l.questions || []).map(q => ({ ...q, sourceTitle: stripUnitSuffix(l.title) })));

  const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, count);

  examState = {
    course,
    questions: shuffled,
    current: 0,
    answers: new Array(shuffled.length).fill(null),
    secondsLeft: minutes * 60,
    submitted: false
  };

  if (examTimerInterval) clearInterval(examTimerInterval);
  const examKey = `exam:${course.id}`;
  trackerReset(examKey);
  trackerStart(examKey);
  examTimerInterval = setInterval(() => {
    if (!examState) return clearInterval(examTimerInterval);
    examState.secondsLeft--;
    updateExamTimerDisplay();
    if (examState.secondsLeft <= 0) {
      clearInterval(examTimerInterval);
      submitPracticeExam();
    }
  }, 1000);

  renderExamQuestion();
};

function updateExamTimerDisplay() {
  const el = document.getElementById("examTimer");
  if (!el || !examState) return;
  const m = Math.floor(Math.max(0, examState.secondsLeft) / 60);
  const s = Math.max(0, examState.secondsLeft) % 60;
  el.textContent = `${m}:${String(s).padStart(2, "0")}`;
  el.classList.toggle("exam-timer-low", examState.secondsLeft <= 60);
}

function renderExamQuestion() {
  if (!examState) return;
  const { questions, current, course, answers } = examState;
  const q = questions[current];
  const container = document.getElementById("lessonViewContent");

  container.innerHTML = `
    <div class="quiz-wrap">
      <div class="exam-header">
        <div class="quiz-progress-row">
          <span>Question ${current + 1} of ${questions.length}</span>
          <span class="exam-timer" id="examTimer">--:--</span>
        </div>
        <div class="quiz-pbar-outer"><div class="quiz-pbar-inner" style="width:${Math.round((current / questions.length) * 100)}%"></div></div>
      </div>
      <div class="quiz-question-card">
        <div class="question-text">${q.q}</div>
        <div class="options-list">
          ${q.options.map((opt, i) => `
            <button class="option-btn ${answers[current] === i ? "selected" : ""}" onclick="selectExamAnswer(${i})">${opt}</button>
          `).join("")}
        </div>
        <div class="exam-nav-row">
          <button class="admin-btn-sm ghost" onclick="examPrev()" ${current === 0 ? "disabled" : ""}>← Previous</button>
          ${current + 1 === questions.length
            ? `<button class="btn-primary" onclick="submitPracticeExam()">Submit Exam</button>`
            : `<button class="btn-primary" onclick="examNext()">Next →</button>`}
        </div>
      </div>
    </div>
  `;
  updateExamTimerDisplay();
}

window.selectExamAnswer = function(idx) {
  if (!examState) return;
  examState.answers[examState.current] = idx;
  renderExamQuestion();
};

window.examNext = function() {
  if (!examState) return;
  examState.current = Math.min(examState.current + 1, examState.questions.length - 1);
  renderExamQuestion();
};

window.examPrev = function() {
  if (!examState) return;
  examState.current = Math.max(examState.current - 1, 0);
  renderExamQuestion();
};

window.submitPracticeExam = async function() {
  if (!examState || examState.submitted) return;
  examState.submitted = true;
  if (examTimerInterval) clearInterval(examTimerInterval);

  const { questions, answers, course } = examState;
  const examKey = `exam:${course.id}`;
  const secs = trackerSeconds(examKey);
  trackerStop();

  const scored = questions.map((q, i) => ({ ...q, userAnswer: answers[i], correct: answers[i] === q.answer }));
  const numCorrect = scored.filter(s => s.correct).length;
  const pct = Math.round((numCorrect / questions.length) * 100);
  const xpEarned = Math.round(questions.length * 0.5 * (pct / 100));

  const container = document.getElementById("lessonViewContent");
  container.innerHTML = `
    <div class="quiz-wrap">
      <div class="quiz-results">
        <div class="results-title">${pct >= 80 ? "Great Job!" : pct >= 60 ? "Good Work!" : "Keep Studying!"}</div>
        <div class="results-score">${numCorrect} / ${questions.length} correct (${pct}%)</div>
        <div class="results-xp" id="examXpLine">+${xpEarned} XP Earned</div>
        <div class="results-btns">
          <button class="btn-primary" onclick="reviewExam()">Review Answers</button>
          <button class="btn-primary" onclick="openCourse('${course.id}')">Back to Course</button>
        </div>
      </div>
    </div>
  `;

  if (pct >= 80) {
    const card = document.querySelector(".quiz-results");
    if (card) f4gBurstFrom(card, 34);
  }

  if (currentUser && userData) {
    try {
      const attempt = {
        courseId: course.id, courseTitle: course.title,
        date: new Date().toISOString(), score: numCorrect, total: questions.length, pct,
        durationSec: secs
      };
      const attempts = [...(userData.examAttempts || []), attempt].slice(-50);
      await updateDoc(doc(db, "users", currentUser.uid), { examAttempts: attempts });
      userData.examAttempts = attempts;

      const award = await awardXP({
        xp: xpEarned,
        type: "exam",
        lessonId: `exam-${course.id}`,
        title: `${course.title} practice exam`,
        detail: `${numCorrect}/${questions.length} correct (${pct}%)`,
        durationSec: secs,
        minSec: questions.length * XPG.MIN_SEC_PER_QUESTION,
        score: pct
      });
      const line = document.getElementById("examXpLine");
      const text = xpgOutcomeText(award, xpEarned);
      if (line && text) line.textContent = text;
      renderSidebar();
    } catch (e) {
      console.error("Failed to save exam attempt:", e);
    }
  }

  examState.scored = scored;
};

window.reviewExam = function() {
  if (!examState?.scored) return;
  const container = document.getElementById("lessonViewContent");
  container.innerHTML = `
    <div class="quiz-wrap">
      <div class="quiz-back" onclick="openCourse('${examState.course.id}')">← ${examState.course.title}</div>
      <h2 style="margin-bottom:16px;">Exam Review</h2>
      ${examState.scored.map((q, i) => `
        <div class="quiz-question-card" style="margin-bottom:16px;">
          <div style="font-size:12px;color:var(--muted);font-weight:700;margin-bottom:8px;">${q.sourceTitle}</div>
          <div class="question-text" style="font-size:16px;">${i + 1}. ${q.q}</div>
          <div class="options-list">
            ${q.options.map((opt, oi) => `
              <div class="option-btn" style="cursor:default;${oi === q.answer ? "border-color:var(--green);background:#dcfce7;color:#166534;" : oi === q.userAnswer ? "border-color:var(--red);background:#fee2e2;color:#991b1b;" : ""}">${opt}</div>
            `).join("")}
          </div>
          ${q.explanation ? `<div class="explanation-box show">${q.explanation}</div>` : ""}
        </div>
      `).join("")}
    </div>
  `;
};


/* =========================================================================
   FARM4GLASS — PRACTICE EXAMS
   Browse: cluster → District / Association / ICDC → Exam 1–5.
   Firestore "practiceExams" documents:
     { id, cluster, level, examNumber, title, url, description, addedAt }
   ========================================================================= */

const PRACTICE_EXAM_CLUSTERS = [
  "Business Administration Core",
  "Business Management + Administration",
  "Entrepreneurship",
  "Finance",
  "Hospitality + Tourism",
  "Marketing",
  "Personal Financial Literacy"
];
const PRACTICE_EXAM_LEVELS = ["District", "Association", "ICDC"];

let practiceExams = [];
let practiceExamsLoaded = false;
let practiceExamsLoading = false;
let peSelectedCluster = null;
let peSelectedLevel = null;
let peSelectedExamId = null;
let peEditingId = null;

function practiceExamSort() {
  practiceExams.sort((a, b) =>
    PRACTICE_EXAM_CLUSTERS.indexOf(a.cluster) - PRACTICE_EXAM_CLUSTERS.indexOf(b.cluster) ||
    PRACTICE_EXAM_LEVELS.indexOf(a.level) - PRACTICE_EXAM_LEVELS.indexOf(b.level) ||
    Number(a.examNumber) - Number(b.examNumber)
  );
}

async function loadPracticeExams() {
  if (practiceExamsLoading || practiceExamsLoaded) return;
  practiceExamsLoading = true;
  try {
    const snap = await getDocs(collection(db, "practiceExams"));
    practiceExams = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    practiceExamSort();
  } catch (e) {
    console.error('Failed to load practice exams — check Firestore rules for "practiceExams":', e);
    practiceExams = [];
  }
  practiceExamsLoaded = true;
  practiceExamsLoading = false;
  if (document.getElementById("practiceExams")?.classList.contains("active")) {
    renderPracticeExamsTab();
  }
}

function practiceExamsForSelection() {
  return practiceExams.filter(e =>
    e.cluster === peSelectedCluster && e.level === peSelectedLevel
  );
}

function practiceExamByNumber(number) {
  return practiceExamsForSelection().find(e => Number(e.examNumber) === Number(number)) || null;
}

window.peChooseCluster = function(cluster) {
  if (!PRACTICE_EXAM_CLUSTERS.includes(cluster)) return;
  peSelectedCluster = cluster;
  peSelectedLevel = null;
  peSelectedExamId = null;
  renderPracticeExamsTab();
};

window.peChooseLevel = function(level) {
  if (!PRACTICE_EXAM_LEVELS.includes(level)) return;
  peSelectedLevel = level;
  peSelectedExamId = null;
  renderPracticeExamsTab();
};

window.peBackToClusters = function() {
  peSelectedCluster = null;
  peSelectedLevel = null;
  peSelectedExamId = null;
  renderPracticeExamsTab();
};

window.peBackToLevels = function() {
  peSelectedLevel = null;
  peSelectedExamId = null;
  renderPracticeExamsTab();
};

window.peOpenExam = function(id) {
  peSelectedExamId = peSelectedExamId === id ? null : id;
  renderPracticeExamsTab();
};

window.peEdit = function(id) {
  if (!isAdmin(currentUser)) return;
  peEditingId = id;
  renderPracticeExamsTab();
};

window.peCancelEdit = function() {
  peEditingId = null;
  renderPracticeExamsTab();
};

window.peSave = async function() {
  if (!isAdmin(currentUser)) return;
  const val = id => (document.getElementById(id)?.value || "").trim();
  const cluster = val("pe-admin-cluster");
  const level = val("pe-admin-level");
  const examNumber = Number(val("pe-admin-number"));
  const title = val("pe-admin-title");
  const url = val("pe-admin-url");
  const description = val("pe-admin-desc");

  if (!PRACTICE_EXAM_CLUSTERS.includes(cluster) ||
      !PRACTICE_EXAM_LEVELS.includes(level) ||
      !Number.isInteger(examNumber) || examNumber < 1 || examNumber > 5 ||
      !title || !url) {
    return alert("Choose a cluster, level, exam number (1–5), and enter a title and link.");
  }
  if (!safeUrl(url)) return alert("The exam link needs to start with https://");

  const duplicate = practiceExams.find(e =>
    e.id !== peEditingId && e.cluster === cluster &&
    e.level === level && Number(e.examNumber) === examNumber
  );
  if (duplicate) return alert("That exam slot already has a link. Edit the existing exam instead.");

  const old = peEditingId ? practiceExams.find(e => e.id === peEditingId) : null;
  const id = peEditingId || `pe-${Date.now()}`;
  const examDoc = {
    id, cluster, level, examNumber, title, url, description,
    addedAt: old?.addedAt || new Date().toISOString()
  };

  try {
    await setDoc(doc(db, "practiceExams", id), examDoc);
    const index = practiceExams.findIndex(e => e.id === id);
    if (index >= 0) practiceExams[index] = examDoc;
    else practiceExams.push(examDoc);
    practiceExamSort();
    peEditingId = null;
    renderPracticeExamsTab();
    f4gNotice(old ? "Practice exam updated" : "Practice exam published",
      `${title} is available under ${cluster} · ${level}.`);
  } catch (e) {
    console.error("Couldn't save practice exam:", e);
    alert('Could not save. Check the console and Firestore rules for the "practiceExams" collection.');
  }
};

window.peDelete = async function(id) {
  if (!isAdmin(currentUser)) return;
  const exam = practiceExams.find(e => e.id === id);
  if (!exam || !confirm(`Remove ${exam.title}? The linked file itself will not be deleted.`)) return;
  try {
    await deleteDoc(doc(db, "practiceExams", id));
    practiceExams = practiceExams.filter(e => e.id !== id);
    if (peSelectedExamId === id) peSelectedExamId = null;
    if (peEditingId === id) peEditingId = null;
    renderPracticeExamsTab();
  } catch (e) {
    console.error("Couldn't delete practice exam:", e);
    alert("Could not remove that exam. Check the console.");
  }
};

function practiceExamViewerHtml(exam) {
  const preview = drivePreviewUrl(exam.url);
  const open = driveOpenUrl(exam.url);
  const frame = preview
    ? `<iframe class="rp-frame" src="${esc(preview)}" title="${esc(exam.title)}"></iframe>`
    : `<div class="admin-empty-state">This file may not preview inline. Use the button above to open it.</div>`;
  return `
    <div class="rp-viewer-head">
      <div>
        <div class="rp-viewer-title">${esc(exam.title)}</div>
        ${exam.description ? `<div class="rp-viewer-desc">${esc(exam.description)}</div>` : ""}
      </div>
      <a class="btn-primary rp-open-btn" href="${esc(open)}" target="_blank" rel="noopener">${icon("external")} Open exam</a>
    </div>
    ${frame}
    <div class="pe-disclaimer">Practice exam materials are for study purposes and are not official DECA materials unless explicitly identified as such.</div>
  `;
}

function practiceExamAdminHtml() {
  if (!isAdmin(currentUser)) return "";
  const editing = peEditingId ? practiceExams.find(e => e.id === peEditingId) : null;
  const cluster = editing?.cluster || peSelectedCluster || PRACTICE_EXAM_CLUSTERS[0];
  const level = editing?.level || peSelectedLevel || PRACTICE_EXAM_LEVELS[0];
  const number = editing?.examNumber || 1;
  const records = practiceExams.map(e => `
    <div class="admin-field-row" style="align-items:center;">
      <span style="flex:1;font-size:13px;">
        <strong>${esc(e.cluster)}</strong> · ${esc(e.level)} · Exam ${Number(e.examNumber)} — ${esc(e.title)}
      </span>
      <button class="admin-btn-sm ghost" onclick="peEdit('${esc(e.id)}')">Edit</button>
      <button class="admin-btn-sm danger" onclick="peDelete('${esc(e.id)}')">${icon("trash")}</button>
    </div>
  `).join("") || `<div class="admin-empty-state">No practice exams have been published yet.</div>`;

  return `
    <div class="widget" style="margin-top:28px;">
      <div class="widget-header"><span>${editing ? "Edit practice exam" : "Admin · Add a practice exam"}</span></div>
      <p class="page-sub">Publish one link into a cluster, competition level, and numbered exam slot. Each level has five slots.</p>
      <div class="admin-kpi-form">
        <select id="pe-admin-cluster">${PRACTICE_EXAM_CLUSTERS.map(c => `<option ${c === cluster ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
        <select id="pe-admin-level">${PRACTICE_EXAM_LEVELS.map(l => `<option ${l === level ? "selected" : ""}>${l}</option>`).join("")}</select>
        <select id="pe-admin-number">${[1,2,3,4,5].map(n => `<option value="${n}" ${n === Number(number) ? "selected" : ""}>Exam ${n}</option>`).join("")}</select>
        <input type="text" id="pe-admin-title" placeholder="Exam title (e.g. Marketing District Exam 1)" value="${editing ? esc(editing.title) : ""}">
        <input type="url" id="pe-admin-url" placeholder="Google Drive share link or PDF URL" value="${editing ? esc(editing.url) : ""}">
        <textarea id="pe-admin-desc" rows="2" placeholder="Short description (optional)">${editing ? esc(editing.description || "") : ""}</textarea>
        <div style="display:flex;gap:10px;">
          <button class="admin-btn-sm" onclick="peSave()">${editing ? "Save changes" : "Publish exam"}</button>
          ${editing ? `<button class="admin-btn-sm ghost" onclick="peCancelEdit()">Cancel</button>` : ""}
        </div>
      </div>
      <div style="margin-top:18px;">${records}</div>
    </div>
  `;
}

function renderPracticeExamsTab() {
  const container = document.getElementById("practiceExamsContent");
  if (!container) return;
  if (!practiceExamsLoaded) {
    container.innerHTML = `<div class="admin-empty-state">Loading practice exams...</div>`;
    loadPracticeExams();
    return;
  }

  let content = "";
  if (!peSelectedCluster) {
    content = `
      <div class="course-grid">
        ${PRACTICE_EXAM_CLUSTERS.map((cluster, i) => {
          const count = practiceExams.filter(e => e.cluster === cluster).length;
          return `
            <button class="course-card-new" style="text-align:left;border:0;cursor:pointer;" onclick="peChooseCluster('${esc(cluster)}')">
              <div class="cc-body">
                <div class="cc-icon">${icon("book")}</div>
                <div class="cc-title">${esc(cluster)}</div>
                <div class="cc-footer"><span class="cc-pct">${count} ${count === 1 ? "exam" : "exams"} available</span><span class="cc-start">Choose ›</span></div>
              </div>
            </button>`;
        }).join("")}
      </div>`;
  } else if (!peSelectedLevel) {
    content = `
      <div class="lv-back" onclick="peBackToClusters()">← All clusters</div>
      <div class="rp-event-head"><h2>${esc(peSelectedCluster)}</h2><div class="page-sub">Choose your competition level</div></div>
      <div class="course-grid">
        ${PRACTICE_EXAM_LEVELS.map(level => {
          const count = practiceExams.filter(e => e.cluster === peSelectedCluster && e.level === level).length;
          return `
            <button class="course-card-new" style="text-align:left;border:0;cursor:pointer;" onclick="peChooseLevel('${level}')">
              <div class="cc-body">
                <div class="cc-title">${level}</div>
                <div class="cc-footer"><span class="cc-pct">${count} of 5 exams available</span><span class="cc-start">Open ›</span></div>
              </div>
            </button>`;
        }).join("")}
      </div>`;
  } else {
    const selected = peSelectedExamId ? practiceExams.find(e => e.id === peSelectedExamId) : null;
    const cards = [1,2,3,4,5].map(n => {
      const exam = practiceExamByNumber(n);
      return `
        <button class="course-card-new" style="text-align:left;border:0;cursor:${exam ? "pointer" : "default"};${exam ? "" : "opacity:.62;"}"
                ${exam ? `onclick="peOpenExam('${esc(exam.id)}')"` : "disabled"}>
          <div class="cc-body">
            <div class="cc-icon">${icon(exam ? "file" : "clipboard")}</div>
            <div class="cc-title">${exam ? esc(exam.title) : `Exam ${n}`}</div>
            <div class="cc-footer"><span class="cc-pct">${exam ? "Ready to practice" : "Coming soon"}</span><span class="cc-start">${exam ? "Open ›" : "Not published"}</span></div>
          </div>
        </button>`;
    }).join("");
    content = `
      <div class="lv-back" onclick="peBackToLevels()">← ${esc(peSelectedCluster)}</div>
      <div class="rp-event-head"><h2>${esc(peSelectedLevel)} Exams</h2><div class="page-sub">${esc(peSelectedCluster)} · choose one of the five exams</div></div>
      <div class="course-grid">${cards}</div>
      ${selected ? `<div class="rp-viewer" style="margin-top:24px;">${practiceExamViewerHtml(selected)}</div>` : ""}
    `;
  }

  container.innerHTML = `${content}${practiceExamAdminHtml()}`;
}

/* =========================================================================
   FARM4GLASS — PRACTICE ROLEPLAYS
   Browse: search + category → event bubble → instructional area → roleplay.
   Instructional areas come from the KPI database (k.area), so the list
   matches whatever your PI data says. Only areas with roleplays appear.
   Firestore "roleplays": { id, eventCode, area, title, url, description, addedAt }
   ========================================================================= */

let roleplays = [];
let roleplaysLoaded = false;
let rpCategory = "All Events";
let rpQuery = "";
let rpSelectedEvent = null;
let rpSelectedArea = null;
let rpSelectedId = null;
let adminEditingRoleplayId = null;

const RP_NO_AREA = "Not categorized";

/* ---- event index, from DECA_ROLEPLAY_EVENTS ---- */
function roleplayEventIndex() {
  const out = [];
  Object.entries(DECA_ROLEPLAY_EVENTS).forEach(([category, items]) => {
    items.forEach(label => out.push({
      code: plannerEventCode(label),
      label,
      name: label.replace(/\s*\([^)]+\)\s*$/, ""),
      category
    }));
  });
  return out;
}
function roleplayEventByCode(code) {
  return roleplayEventIndex().find(e => e.code === code) || null;
}
function roleplayCategories() {
  return ["All Events", ...Object.keys(DECA_ROLEPLAY_EVENTS)];
}
function roleplaysForEvent(code) {
  return roleplays
    .filter(r => (r.eventCode || "").toUpperCase() === String(code || "").toUpperCase())
    .sort((a, b) => (a.title || "").localeCompare(b.title || "", undefined, { numeric: true }));
}
function rpAreaOf(r) {
  return String(r.area || "").trim() || RP_NO_AREA;
}
// Only areas that actually have roleplays, so students never open an empty one.
function rpAreasForEvent(code) {
  const counts = new Map();
  roleplaysForEvent(code).forEach(r => {
    const a = rpAreaOf(r);
    counts.set(a, (counts.get(a) || 0) + 1);
  });
  return [...counts.entries()]
    .map(([area, n]) => ({ area, n }))
    .sort((a, b) => a.area === RP_NO_AREA ? 1 : b.area === RP_NO_AREA ? -1 : a.area.localeCompare(b.area));
}
function roleplaysForArea(code, area) {
  return roleplaysForEvent(code).filter(r => rpAreaOf(r) === area);
}
// Every instructional area the KPI data knows about — used by the admin form.
function allInstructionalAreas() {
  const fromKpis = kpis.map(k => String(k.area || "").trim()).filter(Boolean);
  const fromRoleplays = roleplays.map(r => String(r.area || "").trim()).filter(Boolean);
  return [...new Set([...fromKpis, ...fromRoleplays])].sort();
}

/* ---- Google Drive links ----
   A normal /view share link renders as a blank frame; /preview works.
   The file must be shared "Anyone with the link — Viewer". */
function driveFileId(url) {
  const raw = String(url || "");
  const m = raw.match(/\/file\/d\/([A-Za-z0-9_-]{10,})/) || raw.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  return m ? m[1] : null;
}
function drivePreviewUrl(url) {
  const id = driveFileId(url);
  return id ? `https://drive.google.com/file/d/${id}/preview` : "";
}
function driveOpenUrl(url) {
  const id = driveFileId(url);
  return id ? `https://drive.google.com/file/d/${id}/view` : safeUrl(url);
}

async function loadRoleplays() {
  try {
    const snap = await getDocs(collection(db, "roleplays"));
    roleplays = snap.docs.map(d => d.data());
    roleplaysLoaded = true;
    if (document.getElementById("roleplays")?.classList.contains("active")) renderRoleplaysTab();
    if (adminActiveSubTab === "roleplays" && document.getElementById("admin")?.classList.contains("active")) renderAdminRoleplaysSection();
  } catch (e) {
    console.error("Failed to load practice roleplays:", e);
    roleplaysLoaded = true;
  }
}

/* ---- navigation ---- */
window.rpFilterCategory = function(cat) { rpCategory = cat; renderRoleplaysTab(); };
window.rpOpenEvent = function(code) {
  rpSelectedEvent = code; rpSelectedArea = null; rpSelectedId = null; rpQuery = "";
  renderRoleplaysTab(); window.scrollTo({ top: 0, behavior: "smooth" });
};
window.rpOpenArea = function(encoded) {
  rpSelectedArea = decodeURIComponent(encoded); rpSelectedId = null;
  renderRoleplaysTab(); window.scrollTo({ top: 0, behavior: "smooth" });
};
window.rpBackToEvents = function() {
  rpSelectedEvent = null; rpSelectedArea = null; rpSelectedId = null; rpQuery = "";
  renderRoleplaysTab();
};
window.rpBackToAreas = function() {
  rpSelectedArea = null; rpSelectedId = null; renderRoleplaysTab();
};
window.rpSelect = function(id) { rpSelectedId = id; renderRoleplaysTab(); };

// Only the results block re-renders, so the search box keeps focus as you type.
window.rpSearch = function(value) {
  rpQuery = String(value || "").toLowerCase().trim();
  const el = document.getElementById("rpResults");
  if (el) el.innerHTML = rpResultsHtml();
};

// Jump straight to a roleplay from a search hit.
window.rpJumpTo = function(id) {
  const r = roleplays.find(x => x.id === id);
  if (!r) return;
  rpSelectedEvent = r.eventCode;
  rpSelectedArea = rpAreaOf(r);
  rpSelectedId = r.id;
  rpQuery = "";
  renderRoleplaysTab();
  window.scrollTo({ top: 0, behavior: "smooth" });
};

function rpMatches(r, q) {
  const ev = roleplayEventByCode(r.eventCode);
  return `${r.title || ""} ${r.description || ""} ${rpAreaOf(r)} ${r.eventCode || ""} ${ev ? ev.name : ""}`
    .toLowerCase().includes(q);
}

// Search matches the competitive event itself — name, code, and category —
// not individual roleplay titles, descriptions, or instructional areas.
function rpEventMatches(e, q) {
  return `${e.name} ${e.code} ${e.category}`.toLowerCase().includes(q);
}

/* ---- rendering ---- */
function renderRoleplaysTab() {
  const container = document.getElementById("roleplaysContent");
  if (!container) return;
  if (!roleplaysLoaded) {
    container.innerHTML = `<div class="admin-empty-state">Loading practice roleplays...</div>`;
    return;
  }

  // Search only applies at the top-level event grid.
  if (rpSelectedEvent && rpSelectedArea) return renderRoleplayListView(container);
  if (rpSelectedEvent) return renderRoleplayAreaView(container);

  container.innerHTML = `
    <div class="rp-search-wrap">
      <span class="rp-search-icon">${icon("search")}</span>
      <input type="text" id="rpSearchBox" placeholder="Search competitive events (e.g. Retail Merchandising, RMS)..."
             value="${esc(rpQuery)}" oninput="rpSearch(this.value)">
    </div>
    <div class="category-filters" id="rpFilters">
      ${roleplayCategories().map(cat => `
        <button class="cat-btn ${cat === rpCategory ? "active" : ""}" onclick="rpFilterCategory('${cat}')">${esc(cat)}</button>
      `).join("")}
    </div>
    <div id="rpResults">${rpResultsHtml()}</div>
  `;
}

function rpResultsHtml() {
  const events = roleplayEventIndex().filter(e => {
    const matchCat = rpCategory === "All Events" || e.category === rpCategory;
    const matchQ = !rpQuery || rpEventMatches(e, rpQuery);
    return matchCat && matchQ;
  });

  const cards = events.map(e => {
    const n = roleplaysForEvent(e.code).length;
    const areas = rpAreasForEvent(e.code).length;
    return `
      <div class="course-card-new rp-event-card ${n ? "" : "rp-empty"}" onclick="rpOpenEvent('${esc(e.code)}')">
        <div class="cc-body">
          <div class="cc-icon rp-event-icon">${icon("users")}</div>
          <div class="cc-title">${esc(e.name)}</div>
          <div class="cc-desc">${esc(e.category)}</div>
          <div class="cc-footer">
            <span class="cc-pct">${n} ${n === 1 ? "roleplay" : "roleplays"}${areas ? ` · ${areas} ${areas === 1 ? "area" : "areas"}` : ""}</span>
            <span class="cc-start">${n ? "Open" : "None yet"} ›</span>
          </div>
        </div>
      </div>`;
  }).join("");

  return `<div class="course-grid">${cards || `<div class="admin-empty-state">No events match "${esc(rpQuery)}".</div>`}</div>`;
}

function renderRoleplayAreaView(container) {
  const ev = roleplayEventByCode(rpSelectedEvent);
  const areas = rpAreasForEvent(rpSelectedEvent);

  const cards = areas.map(a => `
    <div class="course-card-new rp-area-card" onclick="rpOpenArea('${encodeURIComponent(a.area)}')">
      <div class="cc-body">
        <div class="cc-title">${esc(a.area)}</div>
        <div class="cc-footer">
          <span class="cc-pct">${a.n} ${a.n === 1 ? "roleplay" : "roleplays"}</span>
          <span class="cc-start">Open ›</span>
        </div>
      </div>
    </div>`).join("");

  container.innerHTML = `
    <div class="lv-back" onclick="rpBackToEvents()">← All events</div>
    <div class="rp-event-head">
      <h2>${esc(ev ? ev.name : rpSelectedEvent)}</h2>
      <div class="page-sub">${esc(ev ? ev.category : "")} · pick an instructional area</div>
    </div>
    <div class="course-grid">${cards || `<div class="admin-empty-state">No practice roleplays for this event yet — check back soon.</div>`}</div>
  `;
}

function renderRoleplayListView(container) {
  const ev = roleplayEventByCode(rpSelectedEvent);
  const list = roleplaysForArea(rpSelectedEvent, rpSelectedArea);
  if (!rpSelectedId || !list.some(r => r.id === rpSelectedId)) rpSelectedId = list[0]?.id || null;
  const selected = list.find(r => r.id === rpSelectedId) || null;

  const listHtml = list.map(r => `
    <button class="rp-list-item ${r.id === rpSelectedId ? "active" : ""}" onclick="rpSelect('${esc(r.id)}')">
      ${icon("file")}<span class="rp-list-title">${esc(r.title)}</span>
    </button>`).join("") || `<div class="admin-empty-state">Nothing here yet.</div>`;

  container.innerHTML = `
    <div class="lv-back" onclick="rpBackToAreas()">← ${esc(ev ? ev.name : rpSelectedEvent)}</div>
    <div class="rp-event-head">
      <h2>${esc(rpSelectedArea)}</h2>
      <div class="page-sub">${esc(ev ? ev.name : "")} · ${list.length} practice ${list.length === 1 ? "roleplay" : "roleplays"}</div>
    </div>
    <div class="rp-layout">
      <div class="rp-list">${listHtml}</div>
      <div class="rp-viewer">${selected ? renderRoleplayViewer(selected) : ""}</div>
    </div>
  `;
}

function renderRoleplayViewer(r) {
  const preview = drivePreviewUrl(r.url);
  const open = driveOpenUrl(r.url);
  const frameHtml = preview
    ? `<iframe class="rp-frame" src="${esc(preview)}" title="${esc(r.title)}"></iframe>`
    : open
      ? `<object class="rp-frame" data="${esc(open)}" type="application/pdf">
           <div class="admin-empty-state">Your browser can't show this inline — use the button above.</div>
         </object>`
      : `<div class="admin-empty-state">This roleplay doesn't have a working link yet.</div>`;

  return `
    <div class="rp-viewer-head">
      <div>
        <div class="rp-viewer-title">${esc(r.title)}</div>
        ${r.description ? `<div class="rp-viewer-desc">${esc(r.description)}</div>` : ""}
      </div>
      ${open ? `<a class="btn-primary rp-open-btn" href="${esc(open)}" target="_blank" rel="noopener">${icon("external")} Open in new tab</a>` : ""}
    </div>
    ${frameHtml}
    <div class="pe-disclaimer">
      Practice materials written by the Farm4Glass team — not official DECA roleplays, and not endorsed by DECA Inc.
      Time yourself and present out loud; reading it silently is the fastest way to feel ready and not be.
    </div>
  `;
}

/* ---- admin ---- */
function renderAdminRoleplaysSection() {
  const body = document.getElementById("adminSubtabBody");
  if (!body) return;
  const editing = adminEditingRoleplayId ? roleplays.find(r => r.id === adminEditingRoleplayId) : null;

  const eventOptions = Object.entries(DECA_ROLEPLAY_EVENTS).map(([cat, items]) =>
    `<optgroup label="${esc(cat)}">${items.map(label => {
      const code = plannerEventCode(label);
      return `<option value="${esc(code)}" ${editing && editing.eventCode === code ? "selected" : ""}>${esc(label)}</option>`;
    }).join("")}</optgroup>`).join("");

  const areaOptions = allInstructionalAreas().map(a => `<option value="${esc(a)}"></option>`).join("");

  const grouped = roleplayEventIndex()
    .map(e => ({ e, items: roleplaysForEvent(e.code) }))
    .filter(g => g.items.length);

  const listHtml = grouped.map(g => `
    <div class="admin-lesson-block">
      <div class="admin-lesson-head"><h4>${esc(g.e.name)} <span style="font-weight:600;color:var(--muted);font-size:12px;">— ${g.items.length}</span></h4></div>
      ${g.items.map(r => `
        <div class="admin-field-row" style="align-items:center;">
          <span style="flex:1;font-size:13px;">
            ${esc(r.title)}
            <span style="color:var(--muted);">— ${esc(rpAreaOf(r))}</span>
            ${driveFileId(r.url) ? "" : " <em style='color:var(--muted);'>(not a Drive link)</em>"}
          </span>
          <button class="admin-btn-sm ghost" onclick="adminEditRoleplay('${esc(r.id)}')">Edit</button>
          <button class="admin-btn-sm danger" onclick="adminDeleteRoleplay('${esc(r.id)}')">${icon("trash")}</button>
        </div>`).join("")}
    </div>`).join("") || `<div class="admin-empty-state">No practice roleplays yet.</div>`;

  body.innerHTML = `
    <datalist id="rpAreaList">${areaOptions}</datalist>
    <div class="admin-seed-banner">
      <div>Paste the normal Google Drive share link — it's converted to a preview link automatically. The file must be shared as <strong>Anyone with the link — Viewer</strong>, or students hit a sign-in wall instead of the PDF. The instructional area list autocompletes from your KPI database, so reuse an existing name where one fits.</div>
    </div>
    <div class="admin-layout">
      <div class="admin-course-list">${listHtml}</div>
      <div class="admin-panel-body">
        <h3 style="margin-bottom:16px;">${editing ? "Edit Practice Roleplay" : "Add a Practice Roleplay"}</h3>
        <div class="admin-kpi-form">
          <select id="rp-event">${eventOptions}</select>
          <input type="text" id="rp-area" list="rpAreaList" placeholder="Instructional area (e.g. Channel Management)" value="${editing ? esc(editing.area || "") : ""}">
          <input type="text" id="rp-title" placeholder="Title (e.g. RMS #3 — Inventory Shrinkage)" value="${editing ? esc(editing.title) : ""}">
          <input type="url" id="rp-url" placeholder="Google Drive share link" value="${editing ? esc(editing.url || "") : ""}">
          <textarea id="rp-desc" rows="2" placeholder="Short description (optional — shown above the preview)">${editing ? esc(editing.description || "") : ""}</textarea>
          <div style="display:flex;gap:10px;">
            <button class="admin-btn-sm" onclick="adminSaveRoleplay()">${editing ? "Save Changes" : "Add Roleplay"}</button>
            ${editing ? `<button class="admin-btn-sm ghost" onclick="adminCancelEditRoleplay()">Cancel</button>` : ""}
          </div>
        </div>
      </div>
    </div>
  `;
}

window.adminEditRoleplay = function(id) { adminEditingRoleplayId = id; renderAdminRoleplaysSection(); };
window.adminCancelEditRoleplay = function() { adminEditingRoleplayId = null; renderAdminRoleplaysSection(); };

window.adminSaveRoleplay = async function() {
  const eventCode = document.getElementById("rp-event").value;
  const area = document.getElementById("rp-area").value.trim();
  const title = document.getElementById("rp-title").value.trim();
  const url = document.getElementById("rp-url").value.trim();
  const description = document.getElementById("rp-desc").value.trim();

  if (!eventCode || !title || !url) return alert("Please pick an event and fill in the title and link.");
  if (!safeUrl(url)) return alert("The link needs to start with https://");
  if (!area && !confirm("No instructional area set — this will show under \"Not categorized\". Save anyway?")) return;
  if (!driveFileId(url) && !/\.pdf($|\?)/i.test(url)) {
    if (!confirm("That doesn't look like a Google Drive link or a direct PDF, so it may not preview inline. Save anyway?")) return;
  }

  const editing = adminEditingRoleplayId ? roleplays.find(r => r.id === adminEditingRoleplayId) : null;
  const id = adminEditingRoleplayId || `rp-${Date.now()}`;
  const rpDoc = { id, eventCode, area, title, url, description, addedAt: editing ? editing.addedAt : new Date().toISOString() };

  try {
    await setDoc(doc(db, "roleplays", id), rpDoc);
    const idx = roleplays.findIndex(r => r.id === id);
    if (idx >= 0) roleplays[idx] = rpDoc; else roleplays.push(rpDoc);
    adminEditingRoleplayId = null;
    renderAdminRoleplaysSection();
    if (document.getElementById("roleplays")) renderRoleplaysTab();
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
};

window.adminDeleteRoleplay = async function(id) {
  if (!confirm("Delete this practice roleplay?")) return;
  try {
    await deleteDoc(doc(db, "roleplays", id));
    roleplays = roleplays.filter(r => r.id !== id);
    if (rpSelectedId === id) rpSelectedId = null;
    renderAdminRoleplaysSection();
    if (document.getElementById("roleplays")) renderRoleplaysTab();
  } catch (e) {
    console.error(e);
    alert("Couldn't delete — check the console.");
  }
};

/* =========================================================================
   PART 1 — CELEBRATION HELPERS (confetti, count-up, milestone notices)
   Geometric shapes only. No emoji anywhere.
   ========================================================================= */

const F4G_COLORS = ["#167db5", "#38bdf8", "#f59e0b", "#059669", "#1e3a5f"];

function f4gReduceMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Confetti burst from a point on screen.
function f4gBurst(x, y, count = 24, spread = 150) {
  if (f4gReduceMotion()) return;
  const layer = document.createElement("div");
  layer.className = "f4g-confetti";

  for (let i = 0; i < count; i++) {
    const piece = document.createElement("i");
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.6;
    const dist = spread * (0.45 + Math.random() * 0.8);

    piece.style.left = `${x}px`;
    piece.style.top = `${y}px`;
    piece.style.background = F4G_COLORS[i % F4G_COLORS.length];
    piece.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
    piece.style.setProperty("--dy", `${Math.sin(angle) * dist + 110}px`);
    piece.style.setProperty("--rot", `${Math.round(Math.random() * 720 - 360)}deg`);
    piece.style.animationDelay = `${Math.random() * 0.09}s`;
    if (i % 3 === 0) piece.classList.add("round");
    if (i % 3 === 1) piece.classList.add("bar");

    layer.appendChild(piece);
  }

  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 1500);
}
window.f4gBurst = f4gBurst;

// Confetti burst centered on an element.
function f4gBurstFrom(el, count = 24) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  f4gBurst(r.left + r.width / 2, r.top + r.height / 2, count);
}
window.f4gBurstFrom = f4gBurstFrom;

// Animated number roll-up for stat cards.
function f4gCountUp(el, to, dur = 800) {
  if (!el) return;
  const from = Number(String(el.textContent).replace(/[^\d.-]/g, "")) || 0;
  const target = Number(to) || 0;

  if (f4gReduceMotion() || from === target) {
    el.textContent = target.toLocaleString();
    return;
  }

  const start = performance.now();
  el.classList.add("f4g-ticking");

  function frame(now) {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = Math.round(from + (target - from) * eased).toLocaleString();
    if (t < 1) {
      requestAnimationFrame(frame);
    } else {
      el.textContent = target.toLocaleString();
      el.classList.remove("f4g-ticking");
    }
  }
  requestAnimationFrame(frame);
}
window.f4gCountUp = f4gCountUp;

// Small slide-in card for milestones (streaks, first review, etc).
// title and sub are treated as HTML — escape anything that came from a user.
function f4gNotice(title, sub = "", ms = 4200) {
  const el = document.createElement("div");
  el.className = "f4g-notice";
  el.innerHTML = `<div class="f4g-notice-title">${title}</div>${sub ? `<div class="f4g-notice-sub">${sub}</div>` : ""}`;
  document.body.appendChild(el);
  setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => el.remove(), 350);
  }, ms);
}
window.f4gNotice = f4gNotice;


/* =========================================================================
   PART 2 — PREPARED EVENT CHECKER
   -------------------------------------------------------------------------
   A student picks their event and uploads their written entry as a PDF. The
   PDF is read IN THE BROWSER with PDF.js — it is never uploaded anywhere, not
   to Firebase, not to Google, not to us. Nothing leaves the student's laptop.

   Every check here is deterministic: page count, word count, and whether
   required text (section headings, "Statement of Assurances", and so on) is
   actually present in the document. There is no guessing and no model, so a
   result is either right or it's a bug — it can never be a confident
   hallucination that costs a student points at a conference.

   Penalty point values shown come ONLY from what an admin typed into
   Admin > Rubrics. If no value was entered, the check says to confirm it in
   the current DECA guidelines rather than inventing a number.

   The AI review code is kept below but DORMANT — flip PE_AI_ENABLED to true
   once App Check and a valid model name are set up, and it comes back as a
   second, clearly-labelled opinion on top of these hard checks.

   Rubric doc shape (Firestore "rubrics" collection, one doc per event):
     {
       id, eventName, eventCode, category,
       pageLimit: number|null,
       wordLimit: number|null,
       requiredText:   [{ phrase, points }],   // points may be null
       penaltyRules:   [{ rule, points }],     // points may be null
       rubricSections: [{ section, criteria }],
       notes: "any extra guideline text pasted by an admin"
     }
   ========================================================================= */

let rubrics = [];
let rubricsLoaded = false;
let peSelectedEventId = null;
let peFile = null;
let peBusy = false;
let peResult = null;
let peResultEvent = null;
let adminEditingRubricId = null;
let peModel = null;

// Set to true only after App Check is configured AND PE_MODEL_NAME is verified
// against the current Firebase AI Logic model list. The checks above work
// regardless of this flag.
const PE_AI_ENABLED = false;
const PE_MODEL_NAME = "gemini-3-flash";

const PE_MAX_MB = 25;
const PDFJS_VERSION = "4.6.82";

// ---- load rubrics -------------------------------------------------------
// Called from startDataLoads(), never at page load — see the DATA LOADS
// section above for why.
async function loadRubrics() {
  try {
    const snap = await getDocs(collection(db, "rubrics"));
    rubrics = snap.docs.map(d => d.data());
  } catch (e) {
    console.error("Failed to load rubrics from Firestore:", e);
  }

  if (!rubrics.length) {
    try {
      const r = await fetch("rubrics.json");
      if (r.ok) rubrics = await r.json();
    } catch (e) {
      console.error("Failed to load rubrics.json:", e);
    }
  }

  rubrics.sort((a, b) => (a.eventName || "").localeCompare(b.eventName || ""));
  rubricsLoaded = true;

  if (document.getElementById("prepared")?.classList.contains("active")) renderPreparedEventTab();
  if (adminActiveSubTab === "rubrics" && document.getElementById("admin")?.classList.contains("active")) renderAdminRubricsSection();
}

// Enough entered to run the deterministic checks?
function rubricHasChecks(r) {
  return !!(r && (r.pageLimit || r.wordLimit || (r.requiredText && r.requiredText.length)));
}

// Enough entered for the (dormant) AI review?
function rubricIsReady(r) {
  return !!(r && ((r.rubricSections && r.rubricSections.length) || (r.penaltyRules && r.penaltyRules.length)));
}

// ---- PDF.js -------------------------------------------------------------
// Loaded on demand the first time someone runs a check, so it costs nothing
// for students who never open this tab.
let pdfjsPromise = null;
function loadPdfJs() {
  if (pdfjsPromise) return pdfjsPromise;
  pdfjsPromise = (async () => {
    const base = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}`;
    const lib = await import(`${base}/pdf.min.mjs`);
    lib.GlobalWorkerOptions.workerSrc = `${base}/pdf.worker.min.mjs`;
    return lib;
  })();
  return pdfjsPromise;
}

async function extractPdfText(file) {
  const pdfjs = await loadPdfJs();
  const data = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data }).promise;

  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.map(it => it.str).join(" "));
  }

  return { pageCount: pdf.numPages, pages, text: pages.join("\n\n") };
}

// Matching is done on a flattened form so curly quotes, double spaces, line
// breaks mid-heading, and capitalization don't cause false misses.
function normalizeForMatch(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[^a-z0-9']+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function countWords(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean ? clean.split(" ").length : 0;
}

// Looks for a penalty rule the admin already entered that covers this check,
// so the point value shown is always one they typed — never one we assumed.
function penaltyPointsFor(rubric, re) {
  const rule = (rubric.penaltyRules || []).find(p => re.test(p.rule || ""));
  return rule && rule.points != null ? rule.points : null;
}

// ---- the checks ---------------------------------------------------------
function buildEntryChecks(rubric, doc) {
  const checks = [];
  const words = countWords(doc.text);
  const normPages = doc.pages.map(normalizeForMatch);
  const normAll = normPages.join(" \n ");

  // A scanned/photographed entry has almost no extractable text. Say so
  // loudly rather than reporting every section as missing.
  const looksScanned = words < 40 && doc.pageCount > 0;
  if (looksScanned) {
    checks.push({
      label: "Text could not be read from this PDF",
      status: "warn",
      detail: `Only ${words} words were readable across ${doc.pageCount} ${doc.pageCount === 1 ? "page" : "pages"}. This usually means the entry was scanned or exported as images rather than text.`,
      fix: "Re-export straight from Google Docs or Word (File > Download > PDF) instead of scanning or screenshotting. Page count below is still accurate.",
      points: null
    });
  }

  // Page limit
  if (rubric.pageLimit) {
    const over = doc.pageCount - rubric.pageLimit;
    checks.push({
      label: `Page limit (${rubric.pageLimit} pages)`,
      status: over > 0 ? "fail" : "pass",
      detail: over > 0
        ? `Your entry is ${doc.pageCount} pages — ${over} over the limit.`
        : `Your entry is ${doc.pageCount} pages, within the ${rubric.pageLimit}-page limit.`,
      fix: over > 0 ? "Cut or condense until you're at or under the limit. Appendices usually count unless your guidelines say otherwise — check yours." : "",
      points: over > 0 ? penaltyPointsFor(rubric, /page limit|page maximum|exceed.*page|too many pages/i) : null
    });
  }

  // Word limit
  if (rubric.wordLimit && !looksScanned) {
    const over = words - rubric.wordLimit;
    checks.push({
      label: `Word limit (${rubric.wordLimit.toLocaleString()} words)`,
      status: over > 0 ? "fail" : "pass",
      detail: over > 0
        ? `Your entry is about ${words.toLocaleString()} words — roughly ${over.toLocaleString()} over.`
        : `Your entry is about ${words.toLocaleString()} words, within the limit.`,
      fix: over > 0 ? "This count comes from the text in the PDF, so it includes headings and captions. Trim the longest sections first." : "",
      points: over > 0 ? penaltyPointsFor(rubric, /word limit|word count|exceed.*word/i) : null
    });
  }

  // Required text (section headings, signed pages, and so on)
  (rubric.requiredText || []).forEach(item => {
    const needle = normalizeForMatch(item.phrase);
    if (!needle) return;

    const pageIdx = normPages.findIndex(p => p.includes(needle));
    const found = pageIdx >= 0 || normAll.includes(needle);

    checks.push({
      label: item.phrase,
      status: looksScanned ? "warn" : (found ? "pass" : "fail"),
      detail: looksScanned
        ? "Couldn't check — no readable text in this PDF."
        : (found
            ? `Found${pageIdx >= 0 ? ` on page ${pageIdx + 1}` : ""}.`
            : "Not found anywhere in the entry."),
      fix: (!found && !looksScanned)
        ? "Check the exact wording against your event's guidelines — this looks for the text as written, so a differently-worded heading won't match."
        : "",
      points: (!found && !looksScanned) ? (item.points ?? null) : null
    });
  });

  const fails = checks.filter(c => c.status === "fail");
  const warns = checks.filter(c => c.status === "warn");
  const knownPoints = fails.reduce((sum, c) => sum + (c.points ?? 0), 0);
  const unknownPoints = fails.some(c => c.points == null);

  return {
    checks,
    pageCount: doc.pageCount,
    wordCount: words,
    failCount: fails.length,
    warnCount: warns.length,
    knownPoints,
    unknownPoints,
    scanned: looksScanned,
    checkedAt: new Date().toISOString()
  };
}

// ---- file handling ------------------------------------------------------
window.peHandleFile = function(input) {
  const file = input.files && input.files[0];
  if (!file) return;

  if (file.type !== "application/pdf") {
    alert("Please upload your entry as a PDF. Export it from Google Docs or Word with File > Download > PDF.");
    input.value = "";
    return;
  }
  if (file.size > PE_MAX_MB * 1024 * 1024) {
    alert(`That PDF is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${PE_MAX_MB} MB — try exporting at a lower image quality.`);
    input.value = "";
    return;
  }

  peFile = file;
  peResult = null;
  renderPreparedEventTab();
};

window.peSelectEvent = function(id) {
  peSelectedEventId = id;
  peResult = null;
  renderPreparedEventTab();
};

window.peClearFile = function() {
  peFile = null;
  peResult = null;
  renderPreparedEventTab();
};

// ---- run the checks ------------------------------------------------------
window.checkPreparedEntry = async function() {
  const rubric = rubrics.find(r => r.id === peSelectedEventId);
  if (!rubric) return alert("Pick your event first.");
  if (!peFile) return alert("Upload your written entry as a PDF first.");
  if (!rubricHasChecks(rubric)) {
    return alert(`No checks have been set up for ${rubric.eventName} yet. An admin needs to add a page limit, a word limit, or required text under Admin > Rubrics.`);
  }

  peBusy = true;
  peResult = null;
  renderPreparedEventTab();

  try {
    const doc = await extractPdfText(peFile);
    peResult = buildEntryChecks(rubric, doc);
    peResultEvent = rubric;
    peBusy = false;
    renderPreparedEventTab();

    const banner = document.querySelector(".pe-score-banner");
    if (banner) f4gBurstFrom(banner, peResult.failCount === 0 ? 34 : 16);

    await savePreparedEventReview(rubric, peResult);
    await awardPreparedEventXP();
  } catch (e) {
    console.error("Prepared Event check failed:", e);
    peBusy = false;
    renderPreparedEventTab();
    alert("Couldn't read that PDF. If it's password-protected or damaged, try re-exporting it. The browser console has the exact error.");
  }
};

async function savePreparedEventReview(rubric, result) {
  if (!currentUser || !userData) return;
  try {
    // Store a compact record so the user doc stays small.
    const entry = {
      eventId: rubric.id,
      eventName: rubric.eventName,
      fileName: peFile ? peFile.name : "",
      date: new Date().toISOString(),
      pageCount: result.pageCount ?? 0,
      wordCount: result.wordCount ?? 0,
      failCount: result.failCount ?? 0,
      knownPoints: result.knownPoints ?? 0,
      unknownPoints: !!result.unknownPoints
    };
    const reviews = [...(userData.preparedEventReviews || []), entry].slice(-10);
    await updateDoc(doc(db, "users", currentUser.uid), { preparedEventReviews: reviews });
    userData.preparedEventReviews = reviews;
  } catch (e) {
    console.error("Couldn't save that check:", e);
  }
}

// One XP award per day so the tab can't be farmed.
async function awardPreparedEventXP() {
  if (!currentUser || !userData) return;
  const today = new Date().toISOString().slice(0, 10);
  if (userData.lastPreparedEventXPDate === today) return;

  try {
    await updateDoc(doc(db, "users", currentUser.uid), { lastPreparedEventXPDate: today });
    userData.lastPreparedEventXPDate = today;
    await awardXP({
      xp: 40,
      type: "review",
      lessonId: "prepared-event-check",
      title: "Prepared event entry check",
      durationSec: 0,
      minSec: 0
    });
    renderSidebar();
  } catch (e) {
    console.error("Couldn't award check XP:", e);
  }
}

// ---- rendering -----------------------------------------------------------
function renderPreparedEventTab() {
  const container = document.getElementById("preparedContent");
  if (!container) return;

  if (!rubricsLoaded) {
    container.innerHTML = `<div class="admin-empty-state">Loading events...</div>`;
    return;
  }
  if (!rubrics.length) {
    container.innerHTML = `<div class="admin-empty-state">No events have been set up yet. An admin can add them under Admin &gt; Rubrics.</div>`;
    return;
  }

  // If they've set a written event on their profile, preselect the matching
  // rubric the first time they open this tab.
  if (!peSelectedEventId && userData?.writtenEvent) {
    const code = (userData.writtenEvent.match(/\(([^)]+)\)\s*$/) || [])[1];
    const guess = rubrics.find(r =>
      (code && r.eventCode && r.eventCode.toLowerCase() === code.toLowerCase()) ||
      userData.writtenEvent.toLowerCase().startsWith((r.eventName || "").toLowerCase())
    );
    if (guess) peSelectedEventId = guess.id;
  }

  const selected = rubrics.find(r => r.id === peSelectedEventId) || null;
  const ready = rubricHasChecks(selected);

  const optionsHtml = [`<option value="">Select your event...</option>`]
    .concat(rubrics.map(r =>
      `<option value="${esc(r.id)}" ${r.id === peSelectedEventId ? "selected" : ""}>${esc(r.eventName)}${rubricHasChecks(r) ? "" : " — checks not set up yet"}</option>`
    )).join("");

  const fileHtml = peFile
    ? `<div class="pe-file">
         ${icon("check")}
         <span>${esc(peFile.name)}</span>
         <span class="pe-file-size">${(peFile.size / 1048576).toFixed(1)} MB</span>
         <button class="admin-btn-sm ghost" onclick="peClearFile()">Remove</button>
       </div>`
    : "";

  const canRun = selected && ready && peFile && !peBusy;

  container.innerHTML = `
    <div class="pe-layout">
      <div>
        <div class="widget">
          <div class="widget-header"><span>Check your entry</span></div>

          <div class="form-group">
            <label>Your DECA Event</label>
            <select id="peEvent" onchange="peSelectEvent(this.value)">${optionsHtml}</select>
          </div>

          ${selected && !ready ? `<div class="planner-warning">${icon("alert")} No checks have been set up for ${esc(selected.eventName)} yet. An admin can add its page limit and required sections under Admin &gt; Rubrics.</div>` : ""}

          <div class="form-group">
            <label>Written Entry (PDF)</label>
            <div class="pe-drop" onclick="document.getElementById('peFileInput').click()">
              ${icon("clipboard")}
              <div class="pe-drop-title">Choose your PDF</div>
              <div class="pe-drop-sub">Up to ${PE_MAX_MB} MB · export from Docs or Word as PDF so page breaks match what a judge sees</div>
            </div>
            <input type="file" id="peFileInput" accept="application/pdf" style="display:none" onchange="peHandleFile(this)">
            ${fileHtml}
          </div>

          <button class="btn-primary" onclick="checkPreparedEntry()" ${canRun ? "" : "disabled style='opacity:.5;cursor:default;'"}>
            ${peBusy ? "Checking..." : "Check My Entry"}
          </button>

          ${peBusy ? `<div class="pe-thinking" style="margin-top:16px;"><span></span><span></span><span></span> Reading your PDF in this browser — usually a couple of seconds.</div>` : ""}

          <div class="pe-disclaimer">
            Your file stays on this device. It's read here in your browser and never uploaded — not to Farm4Glass, not to anyone.
          </div>
        </div>

        ${renderPreparedEventHistory()}
      </div>

      <div>${peResult ? renderPreparedEventResult() : renderPreparedEventPlaceholder(selected)}</div>
    </div>
  `;
}

function renderPreparedEventPlaceholder(selected) {
  return `
    <div class="widget">
      <div class="widget-header"><span>What gets checked</span></div>
      <div class="pe-list">
        <div class="pe-list-row">${icon("file")}<span>Page count, measured against ${selected && selected.pageLimit ? `the ${selected.pageLimit}-page limit for ${esc(selected.eventName)}` : "your event's page limit"}.</span></div>
        <div class="pe-list-row">${icon("search")}<span>Word count across the whole entry, including headings and captions.</span></div>
        <div class="pe-list-row">${icon("check")}<span>Whether required text is actually in the document — section headings, the Statement of Assurances, anything your guidelines demand by name.</span></div>
        <div class="pe-list-row">${icon("alert")}<span>Each miss comes back with the penalty points on file for it, and where in your entry to look.</span></div>
      </div>
      <div class="pe-disclaimer">
        These are mechanical checks, not a score. They catch the formatting mistakes that cost easy points — they can't tell you whether your writing is any good, and they don't check margins, fonts, or spacing. Always read the current DECA guidelines for your event yourself, and have your advisor review the entry before you submit.
      </div>
    </div>
  `;
}

function renderPreparedEventResult() {
  const r = peResult;
  const clean = r.failCount === 0 && r.warnCount === 0;

  const headline = clean
    ? "Everything checked out"
    : r.failCount === 0
      ? `${r.warnCount} thing${r.warnCount === 1 ? "" : "s"} to look at`
      : `${r.failCount} issue${r.failCount === 1 ? "" : "s"} found`;

  const pointsLine = r.failCount === 0
    ? ""
    : r.knownPoints > 0
      ? `<div class="pe-score-num">${r.knownPoints}${r.unknownPoints ? "+" : ""}</div>
         <div class="pe-score-label">penalty points at risk${r.unknownPoints ? " (some rules had no point value on file)" : ""}</div>`
      : `<div class="pe-score-label">Point values for these aren't on file — confirm them in your event's current guidelines.</div>`;

  const checksHtml = r.checks.map(c => `
    <div class="pe-flag ${c.status}">
      <div style="flex:1;">
        <div class="pe-flag-title">${esc(c.label)}</div>
        <div class="pe-flag-body">${c.detail || ""}</div>
        ${c.fix ? `<div class="pe-flag-fix"><strong>Fix:</strong> ${c.fix}</div>` : ""}
      </div>
      <span class="pe-flag-pts">${
        c.status === "pass" ? "OK"
        : c.points != null ? `-${c.points}`
        : c.status === "warn" ? "check"
        : "check guidelines"
      }</span>
    </div>
  `).join("");

  return `
    <div class="pe-score-banner ${clean ? "" : "flagged"}">
      <div class="pe-score-num" style="${r.failCount ? "display:none;" : ""}">${clean ? icon("check") : ""}</div>
      ${pointsLine}
      <div class="pe-score-label">${headline}</div>
      <div class="pe-score-note">
        ${r.pageCount} ${r.pageCount === 1 ? "page" : "pages"} · about ${r.wordCount.toLocaleString()} words.
        Count the pages yourself before you submit — a cover sheet added later changes this.
      </div>
    </div>

    <h2 class="section-title">Checks</h2>
    ${checksHtml || `<div class="admin-empty-state">No checks are set up for this event yet.</div>`}

    <div class="pe-disclaimer">
      Mechanical checks only — not an official score, and not a substitute for the current DECA guidelines for your event.
      They don't check margins, font size, spacing, or anything about the quality of your writing.
      Verify every formatting item yourself and have your advisor read the entry before you submit.
    </div>
  `;
}

function renderPreparedEventHistory() {
  const reviews = (userData?.preparedEventReviews || []).slice().reverse();
  if (!reviews.length) return "";

  return `
    <div class="widget" style="margin-top:20px;">
      <div class="widget-header"><span>Your Past Checks</span></div>
      ${reviews.map(rev => `
        <div class="pe-history-row">
          ${icon("clipboard")}
          <span>${esc(rev.eventName)}</span>
          <span class="pe-history-meta">${Number(rev.failCount) || 0} issue${(rev.failCount ?? 0) === 1 ? "" : "s"} · ${new Date(rev.date).toLocaleDateString()}</span>
        </div>
      `).join("")}
    </div>
  `;
}


/* =========================================================================
   PART 2b — AI REVIEW (DORMANT)
   -------------------------------------------------------------------------
   Left in place, wired to nothing, and gated behind PE_AI_ENABLED at the top
   of PART 2. Turning it on needs three things, in this order:
     1. Firebase App Check registered with a reCAPTCHA v3 site key, pasted
        into RECAPTCHA_V3_SITE_KEY near the top of this file.
     2. PE_MODEL_NAME verified against the current Firebase AI Logic model
        list — a name that doesn't exist fails at request time, not page load.
     3. PE_AI_ENABLED = true, plus a button in renderPreparedEventTab that
        calls analyzePreparedEvent().
   Until then the deterministic checks above are the whole feature, and they
   don't depend on any of it.
   ========================================================================= */

const PE_SYSTEM_INSTRUCTION = `
You are an experienced DECA advisor giving a high school student PRACTICE feedback
on a written/prepared event entry before they submit it. You are not an official
judge and you never claim to be.

Hard rules you must follow:
1. Judge the entry ONLY against the rubric text and penalty rules provided in the
   prompt. Do not apply rules from memory, from other years, or from other events.
2. NEVER invent a penalty point value. If a penalty rule provided to you has no
   point value attached, set "points" to null and say the student should confirm
   the value in the current DECA guidelines. Inventing a number could send a
   student into a conference with wrong information.
3. If you cannot tell from the PDF whether a rule is met (for example the file is
   missing a signed page, or formatting is ambiguous), use status "unclear"
   rather than guessing "fail".
4. Quote or point to specific locations in the entry ("page 4, the Methods
   section") so the student can find what you mean.
5. Be direct about problems but write like a supportive advisor, not a grader.
   Every criticism gets a concrete, actionable fix.
6. Do not use emoji.
7. Return JSON matching the provided schema and nothing else.
`.trim();

function getPreparedEventModel() {
  if (peModel) return peModel;

  const schema = Schema.object({
    properties: {
      overallSummary: Schema.string(),
      rubricFeedback: Schema.array({
        items: Schema.object({
          properties: {
            section: Schema.string(),
            level: Schema.string(),       // "Exceeds" | "Meets" | "Below" | "Little/No Value"
            whyThisLevel: Schema.string(),
            howToImprove: Schema.string()
          }
        })
      }),
      strengths: Schema.array({ items: Schema.string() }),
      topPriorities: Schema.array({ items: Schema.string() })
    }
  });

  const ai = getAI(app, { backend: new GoogleAIBackend() });
  peModel = getGenerativeModel(ai, {
    model: PE_MODEL_NAME,
    systemInstruction: PE_SYSTEM_INSTRUCTION,
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: schema
    }
  });
  return peModel;
}

function buildPreparedEventPrompt(rubric) {
  const sections = (rubric.rubricSections || []).length
    ? rubric.rubricSections.map(s => `- ${s.section}: ${s.criteria}`).join("\n")
    : "(no rubric sections have been entered for this event yet)";

  return `
EVENT: ${rubric.eventName}${rubric.eventCode ? ` (${rubric.eventCode})` : ""}

RUBRIC SECTIONS AND CRITERIA FOR THIS EVENT:
${sections}

${rubric.notes ? `ADDITIONAL GUIDELINE NOTES:\n${rubric.notes}\n` : ""}
The attached PDF is the student's written entry. Page counts, word counts, and
required-section checks have already been done mechanically — do not repeat them
and do not comment on them. Focus only on the quality of the writing.

Do all of the following:
1. For each rubric section above, say which performance level the entry currently
   reads at and exactly what would move it up one level.
2. List genuine strengths — things the student should not change.
3. List the 3-5 highest-impact fixes, in priority order.
`.trim();
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("Couldn't read that file."));
    reader.readAsDataURL(file);
  });
}

window.analyzePreparedEvent = async function() {
  if (!PE_AI_ENABLED) return;
  const rubric = rubrics.find(r => r.id === peSelectedEventId);

  if (!appCheckReady) {
    return alert("This needs App Check turned on. Add your reCAPTCHA v3 site key to RECAPTCHA_V3_SITE_KEY at the top of script.js, then reload.");
  }
  if (!rubric) return alert("Pick your event first.");
  if (!peFile) return alert("Upload your written entry as a PDF first.");
  if (!rubricIsReady(rubric)) {
    return alert(`The rubric for ${rubric.eventName} hasn't been added yet. An admin needs to enter it under Admin > Rubrics.`);
  }

  try {
    const base64 = await fileToBase64(peFile);
    const model = getPreparedEventModel();
    const result = await model.generateContent([
      { inlineData: { mimeType: "application/pdf", data: base64 } },
      { text: buildPreparedEventPrompt(rubric) }
    ]);
    console.log("AI review:", JSON.parse(result.response.text()));
  } catch (e) {
    console.error("Prepared Event AI failed:", e);
  }
};


/* =========================================================================
   PART 3 — ADMIN: RUBRICS
   ========================================================================= */

function parsePenaltyLines(text) {
  return text.split("\n").map(s => s.trim()).filter(Boolean).map(line => {
    const [rule, pts] = line.split("||").map(s => (s || "").trim());
    const points = pts === "" || pts == null ? null : Number(pts);
    return { rule, points: Number.isFinite(points) ? points : null };
  });
}

// Required text lines, same "value || points" convention as the penalty rules.
function parseRequiredLines(text) {
  return text.split("\n").map(s => s.trim()).filter(Boolean).map(line => {
    const [phrase, pts] = line.split("||").map(s => (s || "").trim());
    const points = pts === "" || pts == null ? null : Number(pts);
    return { phrase, points: Number.isFinite(points) ? points : null };
  });
}

function parseSectionLines(text) {
  return text.split("\n").map(s => s.trim()).filter(Boolean).map(line => {
    const [section, criteria] = line.split("||").map(s => (s || "").trim());
    return { section, criteria: criteria || "" };
  });
}

function renderAdminRubricsSection() {
  const body = document.getElementById("adminSubtabBody");
  if (!body) return;

  const editing = adminEditingRubricId ? rubrics.find(r => r.id === adminEditingRubricId) : null;

  const listHtml = rubrics.map(r => `
    <div class="admin-lesson-block">
      <div class="admin-lesson-head">
        <h4>${esc(r.eventName)}</h4>
        <div style="display:flex;gap:8px;">
          <button class="admin-btn-sm ghost" onclick="adminEditRubric('${esc(r.id)}')">Edit</button>
          <button class="admin-btn-sm danger" onclick="adminDeleteRubric('${esc(r.id)}')">${icon("trash")} Delete</button>
        </div>
      </div>
      <div style="font-size:12px;color:var(--muted);">
        ${esc(r.category || "")} · ${r.pageLimit ? `${Number(r.pageLimit)}-page limit · ` : ""}${(r.requiredText || []).length} required · ${(r.penaltyRules || []).length} penalty rules
        ${rubricHasChecks(r) ? "" : " · <strong>no checks set up</strong>"}
      </div>
    </div>
  `).join("") || `<div class="admin-empty-state">No events yet.</div>`;

  const penaltyText = editing
    ? (editing.penaltyRules || []).map(p => `${p.rule}${p.points != null ? ` || ${p.points}` : ""}`).join("\n")
    : "";
  const sectionText = editing
    ? (editing.rubricSections || []).map(s => `${s.section} || ${s.criteria}`).join("\n")
    : "";
  const requiredText = editing
    ? (editing.requiredText || []).map(t => `${t.phrase}${t.points != null ? ` || ${t.points}` : ""}`).join("\n")
    : "";

  body.innerHTML = `
    <div class="admin-seed-banner">
      <div>Paste each event's limits and required text straight from the current DECA guidelines. The entry checker only ever tests what's entered here — an event with nothing entered stays locked for students, and a required phrase is matched on its exact wording.</div>
    </div>
    <div class="admin-layout">
      <div class="admin-course-list">${listHtml}</div>
      <div class="admin-panel-body">
        <h3 style="margin-bottom:16px;">${editing ? "Edit Event Rubric" : "Add an Event Rubric"}</h3>
        <div class="admin-kpi-form">
          <input type="text" id="rubric-name" placeholder="Event name (e.g. Business Growth Plan)" value="${editing ? esc(editing.eventName) : ""}">
          <input type="text" id="rubric-code" placeholder="Event code (e.g. EBG)" value="${editing ? esc(editing.eventCode || "") : ""}">
          <input type="text" id="rubric-category" placeholder="Category (e.g. Entrepreneurship Written Event)" value="${editing ? esc(editing.category || "") : ""}">
          <input type="number" id="rubric-pagelimit" placeholder="Page limit (leave blank if none)" value="${editing && editing.pageLimit != null ? esc(editing.pageLimit) : ""}">
          <input type="number" id="rubric-wordlimit" placeholder="Word limit (leave blank if none)" value="${editing && editing.wordLimit != null ? esc(editing.wordLimit) : ""}">
          <textarea id="rubric-required" rows="7" placeholder="Text the entry MUST contain, one per line. Add penalty points after || if you know them:&#10;Statement of Assurances || 5&#10;Executive Summary&#10;Bibliography || 5&#10;&#10;Matched on exact wording (case and spacing don't matter), so use the heading as students actually type it.">${esc(requiredText)}</textarea>
          <textarea id="rubric-penalties" rows="7" placeholder="One penalty rule per line. Add the point value after || if you know it:&#10;Written entry exceeds the page limit || 5&#10;Statement of Assurances missing or unsigned || 5&#10;Sections not in the required order">${esc(penaltyText)}</textarea>
          <textarea id="rubric-sections" rows="9" placeholder="One rubric section per line, as:  Section name || what the judge is looking for&#10;Executive Summary || Concise overview of the whole entry; hooks the reader; states the ask">${esc(sectionText)}</textarea>
          <textarea id="rubric-notes" rows="3" placeholder="Any extra guideline notes (formatting, appendix rules, etc.)">${editing ? esc(editing.notes || "") : ""}</textarea>
          <div style="display:flex;gap:10px;">
            <button class="admin-btn-sm" onclick="adminSaveRubric()">${editing ? "Save Changes" : "Add Event"}</button>
            ${editing ? `<button class="admin-btn-sm ghost" onclick="adminCancelEditRubric()">Cancel</button>` : ""}
          </div>
        </div>
      </div>
    </div>
  `;
}

window.adminEditRubric = function(id) {
  adminEditingRubricId = id;
  renderAdminRubricsSection();
};

window.adminCancelEditRubric = function() {
  adminEditingRubricId = null;
  renderAdminRubricsSection();
};

window.adminSaveRubric = async function() {
  const eventName = document.getElementById("rubric-name").value.trim();
  const eventCode = document.getElementById("rubric-code").value.trim();
  const category = document.getElementById("rubric-category").value.trim();
  const pageLimitRaw = document.getElementById("rubric-pagelimit").value.trim();
  const notes = document.getElementById("rubric-notes").value.trim();

  if (!eventName) return alert("Please enter an event name.");

  const id = adminEditingRubricId || eventName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || `rubric-${Date.now()}`;
  const wordLimitRaw = document.getElementById("rubric-wordlimit").value.trim();

  const rubricDoc = {
    id, eventName, eventCode, category,
    pageLimit: pageLimitRaw === "" ? null : Number(pageLimitRaw),
    wordLimit: wordLimitRaw === "" ? null : Number(wordLimitRaw),
    requiredText: parseRequiredLines(document.getElementById("rubric-required").value),
    penaltyRules: parsePenaltyLines(document.getElementById("rubric-penalties").value),
    rubricSections: parseSectionLines(document.getElementById("rubric-sections").value),
    notes
  };

  try {
    await setDoc(doc(db, "rubrics", id), rubricDoc);
    const idx = rubrics.findIndex(r => r.id === id);
    if (idx >= 0) rubrics[idx] = rubricDoc; else rubrics.push(rubricDoc);
    rubrics.sort((a, b) => (a.eventName || "").localeCompare(b.eventName || ""));
    adminEditingRubricId = null;
    renderAdminRubricsSection();
  } catch (e) {
    console.error(e);
    alert("Couldn't save — check the console.");
  }
};

window.adminDeleteRubric = async function(id) {
  if (!confirm("Delete this event rubric?")) return;
  try {
    await deleteDoc(doc(db, "rubrics", id));
    rubrics = rubrics.filter(r => r.id !== id);
    renderAdminRubricsSection();
  } catch (e) {
    console.error(e);
    alert("Couldn't delete — check the console.");
  }
};

// One-time import of the starter event list from rubrics.json.
window.adminSeedRubrics = async function() {
  if (!isAdmin(currentUser)) return;
  if (!confirm("Import the starter event list? Existing events with the same ID will be overwritten.")) return;
  try {
    const r = await fetch("rubrics.json");
    const data = await r.json();
    for (const item of data) await setDoc(doc(db, "rubrics", item.id), item);
    alert("Events imported. Now fill in each one's rubric and penalty rules.");
    await loadRubrics();
    renderAdminRubricsSection();
  } catch (e) {
    console.error(e);
    alert("Import failed — check the console.");
  }
};

/* =========================================================================
   FARM4GLASS — MOBILE NAV WIRING
   Builds the landing-page hamburger and the sidebar scrim in JS, so
   index.html doesn't have to carry them. Everything is guarded — if an
   element is already there, it's left alone.
   ========================================================================= */

(function () {
  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  ready(function () {
    /* ---------- 1. landing nav hamburger ---------- */
    var topNav = document.querySelector('.top-nav');

    if (topNav && !topNav.querySelector('.nav-toggle')) {
      var toggle = document.createElement('button');
      toggle.className = 'nav-toggle';
      toggle.setAttribute('aria-label', 'Menu');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.innerHTML = '<span></span><span></span><span></span>';
      topNav.appendChild(toggle);

      toggle.addEventListener('click', function (e) {
        e.stopPropagation();
        var open = topNav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });

      // close after tapping any link or the login button
      topNav.querySelectorAll('.nav-links a, .nav-login-btn').forEach(function (el) {
        el.addEventListener('click', function () {
          topNav.classList.remove('open');
          toggle.setAttribute('aria-expanded', 'false');
        });
      });

      // close when tapping anywhere else on the page
      document.addEventListener('click', function (e) {
        if (topNav.classList.contains('open') && !topNav.contains(e.target)) {
          topNav.classList.remove('open');
          toggle.setAttribute('aria-expanded', 'false');
        }
      });
    }

    /* ---------- 2. portal sidebar ---------- */
    var sidebar = document.querySelector('.sidebar');
    if (!sidebar) return;

    // swap the glyph for three bars so it can animate into an X
    var burger = document.querySelector('.hamburger');
    if (burger && !burger.querySelector('span')) {
      burger.innerHTML = '<span></span><span></span><span></span>';
      burger.setAttribute('aria-label', 'Menu');
    }

    // scrim behind the open sidebar
    var scrim = document.querySelector('.f4g-scrim');
    if (!scrim) {
      scrim = document.createElement('div');
      scrim.className = 'f4g-scrim';
      document.body.appendChild(scrim);
    }

    function sync() {
      var open = sidebar.classList.contains('open');
      scrim.classList.toggle('show', open);
      document.body.classList.toggle('f4g-locked', open);
    }

    // watches whatever the existing hamburger handler does to .sidebar
    new MutationObserver(sync).observe(sidebar, {
      attributes: true,
      attributeFilter: ['class']
    });

    scrim.addEventListener('click', function () {
      sidebar.classList.remove('open');
    });

    // tapping a tab should close the drawer on phones
    sidebar.querySelectorAll('.nav-btn, .logout-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (window.matchMedia('(max-width: 768px)').matches) {
          sidebar.classList.remove('open');
        }
      });
    });

    // never leave the drawer stuck open when rotating to landscape / tablet
    window.addEventListener('resize', function () {
      if (window.innerWidth > 768) sidebar.classList.remove('open');
    });

    sync();
  });
})();


/* =========================================================================
   FARM4GLASS — FARM ICON SET
   Line icons drawn to match the ones already on the site: 24x24 viewBox,
   currentColor, 1.8 stroke, round caps.

     <i class="icon-svg" data-farm-icon="cow"></i>   in HTML
     farmIcon('barn')                                in JS

   Available: barn, cow, goat, bee, wheat, fence
   ========================================================================= */

(function () {
  var OPEN =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ' +
    'xmlns="http://www.w3.org/2000/svg">';

  var PATHS = {
    /* gambrel roof, plank doors with the classic cross-brace */
    barn:
      '<path d="M3 21V11l4-3.5L12 4l5 3.5 4 3.5v10Z"/>' +
      '<path d="M10 21v-6.5h4V21"/>' +
      '<path d="m10 14.5 4 6.5M14 14.5l-4 6.5"/>',

    /* head narrows at the cheeks then widens into the muzzle */
    cow:
      '<path d="M6.5 10c0-3 2.5-5 5.5-5s5.5 2 5.5 5c0 1.3-.4 2.4-1.1 3.3.9.6 1.4 1.5 1.4 2.5 0 2.1-2.4 3.7-5.8 3.7S6.2 17.9 6.2 15.8c0-1 .5-1.9 1.4-2.5A5.3 5.3 0 0 1 6.5 10Z"/>' +
      '<path d="M6.9 8.3 4.4 7.2c-1.4-.6-2.5.9-1.6 2.2.7 1 1.9 1.6 3.3 1.7"/>' +
      '<path d="m17.1 8.3 2.5-1.1c1.4-.6 2.5.9 1.6 2.2-.7 1-1.9 1.6-3.3 1.7"/>' +
      '<path d="M8.6 5.8 7.4 4.1M15.4 5.8l1.2-1.7"/>' +
      '<path d="M10 10h.01M14 10h.01"/>' +
      '<path d="M10.6 15.6h.01M13.4 15.6h.01"/>',

    /* swept-back horns and the beard do the identifying */
    goat:
      '<path d="M8.5 8c0-2.5 1.6-4 3.5-4s3.5 1.5 3.5 4v3.5c0 2.5-1.6 4.5-3.5 4.5s-3.5-2-3.5-4.5Z"/>' +
      '<path d="M9 5.5C7.8 3.6 5.4 2.7 4 3.6c-1 .7-.6 2.2 1 3.2"/>' +
      '<path d="M15 5.5c1.2-1.9 3.6-2.8 5-1.9 1 .7.6 2.2-1 3.2"/>' +
      '<path d="M8.5 8.6 6.6 9.5M15.5 8.6l1.9.9"/>' +
      '<path d="M10.3 9h.01M13.7 9h.01"/>' +
      '<path d="M10.8 12.8h2.4"/>' +
      '<path d="M11 16.2c0 2 .3 3.2 1 4.3.7-1.1 1-2.3 1-4.3"/>',

    bee:
      '<path d="M12 8.5c-2.5 0-4.5 2.2-4.5 5s2 5 4.5 5 4.5-2.2 4.5-5-2-5-4.5-5Z"/>' +
      '<path d="M7.8 12h8.4M8 15.6h8"/>' +
      '<path d="M9.5 8C8 5.5 5 4.5 3.6 6c-1.2 1.3-.2 3.8 2.4 4.6"/>' +
      '<path d="M14.5 8c1.5-2.5 4.5-3.5 5.9-2 1.2 1.3.2 3.8-2.4 4.6"/>' +
      '<path d="M10.8 6.2 9.8 4.4M13.2 6.2l1-1.8"/>',

    wheat:
      '<path d="M12 21V9"/>' +
      '<path d="M12 12c-2.2 0-4-1.8-4-4 2.2 0 4 1.8 4 4Z"/>' +
      '<path d="M12 12c2.2 0 4-1.8 4-4-2.2 0-4 1.8-4 4Z"/>' +
      '<path d="M12 7.5c-2.2 0-4-1.8-4-4 2.2 0 4 1.8 4 4Z"/>' +
      '<path d="M12 7.5c2.2 0 4-1.8 4-4-2.2 0-4 1.8-4 4Z"/>',

    fence:
      '<path d="M5 21V6.5L6.5 5 8 6.5V21"/>' +
      '<path d="M11 21V6.5L12.5 5 14 6.5V21"/>' +
      '<path d="M17 21V6.5L18.5 5 20 6.5V21"/>' +
      '<path d="M3 10h18M3 15h18"/>'
  };

  var FARM_ICONS = {};
  Object.keys(PATHS).forEach(function (k) {
    FARM_ICONS[k] = OPEN + PATHS[k] + '</svg>';
  });

  window.F4G_FARM_ICONS = FARM_ICONS;

  /* Returns a ready-to-drop string, e.g. farmIcon('cow') */
  window.farmIcon = function (name, extraClass) {
    if (!FARM_ICONS[name]) return '';
    return '<i class="icon-svg' + (extraClass ? ' ' + extraClass : '') +
      '" data-farm-icon-done="1">' + FARM_ICONS[name] + '</i>';
  };

  /* Fills any <i data-farm-icon="..."> that hasn't been filled yet */
  function hydrate(root) {
    var scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll('[data-farm-icon]').forEach(function (el) {
      if (el.getAttribute('data-farm-icon-done') === '1') return;
      var svg = FARM_ICONS[el.getAttribute('data-farm-icon')];
      if (!svg) return;
      el.innerHTML = svg;
      el.setAttribute('data-farm-icon-done', '1');
      el.classList.add('icon-svg');
    });
  }
  window.hydrateFarmIcons = hydrate;

  function start() {
    hydrate(document);
    // tabs render their content after load, so keep watching
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        if (muts[i].addedNodes.length) { hydrate(document); return; }
      }
    }).observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState !== 'loading') start();
  else document.addEventListener('DOMContentLoaded', start);
})();


/* =========================================================================
   FARM4GLASS — GUEST SPEAKER VIDEOS
   -------------------------------------------------------------------------
   Self-contained. It reuses script.js's own Firebase handles (db, doc,
   setDoc, deleteDoc, collection, getDocs) and its own helpers (icon, esc,
   safeUrl, isAdmin, currentUser, f4gNotice), so there is no second file to
   load and nothing to go wrong with script order.

   guest-speakers.js is no longer needed — delete it and remove its <script>
   tag from index.html. Keep guest-speakers.css: it styles the student cards.

   Speakers live in the Firestore "guestSpeakers" collection:
     { id, name, role, area, videoUrl, notesUrl, notesLabel,
       recordedOn, order, description, addedAt }
   ========================================================================= */

let gsSpeakers = [];
let gsLoaded = false;
let gsLoading = false;
let gsArea = "All areas";
let gsSelectedId = null;
let gsEditingId = null;

/* ---------- links ---------- */

function gsYoutubeId(url) {
  const raw = String(url || "");
  if (raw.includes("v=")) return raw.split("v=")[1].split("&")[0];
  if (raw.includes("youtu.be/")) return raw.split("youtu.be/")[1].split("?")[0];
  if (raw.includes("/embed/")) return raw.split("/embed/")[1].split("?")[0];
  if (raw.includes("/shorts/")) return raw.split("/shorts/")[1].split("?")[0];
  return "";
}

// Empty means we can't embed it, and the card offers a new-tab link instead.
function gsEmbedUrl(url) {
  const yt = gsYoutubeId(url);
  if (yt) return `https://www.youtube.com/embed/${yt}`;
  const drive = driveFileId(url);
  return drive ? `https://drive.google.com/file/d/${drive}/preview` : "";
}

function gsThumbUrl(url) {
  const yt = gsYoutubeId(url);
  return yt ? `https://img.youtube.com/vi/${yt}/hqdefault.jpg` : "";
}

function gsNotesLabel(s) {
  return String(s.notesLabel || "").trim() || "Key takeaways";
}

/* ---------- load ---------- */

function gsSort() {
  gsSpeakers.sort((a, b) => {
    const oa = a.order == null || a.order === "" ? 9999 : Number(a.order);
    const ob = b.order == null || b.order === "" ? 9999 : Number(b.order);
    return oa - ob || String(a.name || "").localeCompare(String(b.name || ""));
  });
}

// Lazy: the first render of either tab triggers it, so startDataLoads()
// doesn't need touching.
async function loadGuestSpeakers() {
  if (gsLoading || gsLoaded) return;
  gsLoading = true;
  try {
    const snap = await getDocs(collection(db, "guestSpeakers"));
    gsSpeakers = snap.docs.map(d => d.data());
  } catch (e) {
    console.error("Failed to load guest speakers — check Firestore rules for the \"guestSpeakers\" collection:", e);
    gsSpeakers = [];
  }
  gsSort();
  gsLoaded = true;
  gsLoading = false;

  if (document.getElementById("speakers")?.classList.contains("active")) renderGuestSpeakersTab();
  if (document.getElementById("gsAdminMarker")) window.renderGuestSpeakerAdmin();
}

/* ---------- student tab ---------- */

function gsAreas() {
  const found = [...new Set(gsSpeakers.map(s => String(s.area || "").trim()).filter(Boolean))].sort();
  return ["All areas", ...found];
}

window.gsFilterArea = function (area) {
  gsArea = area;
  gsSelectedId = null;
  renderGuestSpeakersTab();
};

window.gsPlay = function (id) {
  gsSelectedId = gsSelectedId === id ? null : id;
  renderGuestSpeakersTab();
};

function renderGuestSpeakersTab() {
  const container = document.getElementById("guestSpeakersContent");
  if (!container) return;

  if (!gsLoaded) {
    container.innerHTML = `<div class="admin-empty-state">Loading talks...</div>`;
    loadGuestSpeakers();
    return;
  }

  const areas = gsAreas();
  if (!areas.includes(gsArea)) gsArea = "All areas";
  const list = gsSpeakers.filter(s => gsArea === "All areas" || String(s.area || "").trim() === gsArea);

  const filtersHtml = areas.length > 1
    ? `<div class="category-filters">${areas.map(a => `
        <button class="cat-btn ${a === gsArea ? "active" : ""}" onclick="gsFilterArea('${esc(a).replace(/'/g, "\\'")}')">${esc(a)}</button>
      `).join("")}</div>`
    : "";

  const cardsHtml = list.map(gsCardHtml).join("") || `
    <div class="admin-empty-state">${
      isAdmin(currentUser)
        ? "No talks yet. Add the first one under Admin &gt; Guest Speakers."
        : "No talks in this area yet — check back soon."
    }</div>`;

  container.innerHTML = `${filtersHtml}<div class="gs-grid">${cardsHtml}</div>`;
}

function gsCardHtml(s) {
  const open = gsSelectedId === s.id;
  const embed = gsEmbedUrl(s.videoUrl);
  const thumb = gsThumbUrl(s.videoUrl);
  const videoLink = safeUrl(s.videoUrl);
  const notesLink = safeUrl(s.notesUrl);

  const mediaHtml = open && embed
    ? `<div class="gs-player"><iframe src="${esc(embed)}" title="${esc(s.name)}" allowfullscreen></iframe></div>`
    : embed
      ? `<button class="gs-thumb ${thumb ? "" : "gs-thumb-blank"}" onclick="gsPlay('${esc(s.id)}')"
                 ${thumb ? `style="background-image:url('${esc(thumb)}')"` : ""}>
           <span class="gs-thumb-play">${icon("play")}</span>
         </button>`
      : `<div class="gs-thumb gs-thumb-blank gs-thumb-static"><span class="gs-thumb-play">${icon("users")}</span></div>`;

  return `
    <article class="gs-card ${open ? "gs-open" : ""}">
      ${mediaHtml}
      <div class="gs-card-body">
        <h3 class="gs-name">${esc(s.name)}</h3>
        ${s.role ? `<div class="gs-role">${esc(s.role)}</div>` : ""}
        <div class="gs-meta">
          ${s.area ? `<span class="gs-area-tag">${esc(s.area)}</span>` : ""}
          ${s.recordedOn ? `<span class="gs-recorded">${esc(s.recordedOn)}</span>` : ""}
        </div>
        ${s.description ? `<p class="gs-desc">${esc(s.description)}</p>` : ""}
        <div class="gs-actions">
          ${embed ? `<button class="gs-play-btn" onclick="gsPlay('${esc(s.id)}')">${icon("play")} ${open ? "Close video" : "Watch the talk"}</button>` : ""}
          ${notesLink ? `<a class="gs-notes-link" href="${esc(notesLink)}" target="_blank" rel="noopener">${icon("file")} ${esc(gsNotesLabel(s))}</a>` : ""}
          ${!embed && videoLink ? `<a class="gs-open-link" href="${esc(videoLink)}" target="_blank" rel="noopener">${icon("external")} Open the video</a>` : ""}
        </div>
      </div>
    </article>
  `;
}

/* ---------- admin subtab ---------- */

window.renderGuestSpeakerAdmin = function () {
  const body = document.getElementById("adminSubtabBody");
  if (!body || !isAdmin(currentUser)) return;

  if (!gsLoaded) {
    body.innerHTML = `<div class="admin-empty-state" id="gsAdminMarker">Loading speakers...</div>`;
    loadGuestSpeakers();
    return;
  }

  const editing = gsEditingId ? gsSpeakers.find(s => s.id === gsEditingId) : null;

  const listHtml = gsSpeakers.map(s => `
    <div class="admin-lesson-block">
      <div class="admin-lesson-head">
        <h4>${esc(s.name)}</h4>
        <div style="display:flex;gap:8px;">
          <button class="admin-btn-sm ghost" onclick="gsEdit('${esc(s.id)}')">Edit</button>
          <button class="admin-btn-sm danger" onclick="gsDelete('${esc(s.id)}')">${icon("trash")}</button>
        </div>
      </div>
      <div style="font-size:12px;color:var(--muted);">
        ${s.area ? esc(s.area) + " · " : ""}${gsEmbedUrl(s.videoUrl) ? "plays inline" : "opens in a new tab"} ·
        ${safeUrl(s.notesUrl) ? esc(gsNotesLabel(s)) + " attached" : "<strong>no takeaways doc</strong>"}
      </div>
    </div>`).join("") || `<div class="admin-empty-state">No talks yet.</div>`;

  const areaList = [...new Set(gsSpeakers.map(s => s.area).filter(Boolean))]
    .map(a => `<option value="${esc(a)}"></option>`).join("");

  body.innerHTML = `
    <span id="gsAdminMarker" hidden></span>
    <datalist id="gsAreaList">${areaList}</datalist>
    <div class="admin-seed-banner">
      <div>Paste a YouTube or Google Drive link for the video, plus the share link for the key-takeaways doc. Anything on Drive or Docs must be shared as <strong>Anyone with the link — Viewer</strong>, or students hit a sign-in wall. A video link that isn't YouTube or Drive still saves — it just opens in a new tab instead of playing in the card.</div>
    </div>
    <div class="admin-layout">
      <div class="admin-course-list">${listHtml}</div>
      <div class="admin-panel-body">
        <h3 style="margin-bottom:16px;">${editing ? "Edit talk" : "Add a talk"}</h3>
        <div class="admin-kpi-form">
          <input type="text" id="gs-name" placeholder="Speaker name" value="${editing ? esc(editing.name) : ""}">
          <input type="text" id="gs-role" placeholder="Who they are (e.g. 2026 ICDC champion, RMS)" value="${editing ? esc(editing.role || "") : ""}">
          <input type="text" id="gs-area" list="gsAreaList" placeholder="Event area (e.g. Corporate Challenges)" value="${editing ? esc(editing.area || "") : ""}">
          <input type="url" id="gs-url" placeholder="Video link — YouTube or Google Drive" value="${editing ? esc(editing.videoUrl || "") : ""}">
          <input type="url" id="gs-notes" placeholder="Key takeaways doc link" value="${editing ? esc(editing.notesUrl || "") : ""}">
          <input type="text" id="gs-notes-label" placeholder="Doc button text (optional — defaults to Key takeaways)" value="${editing ? esc(editing.notesLabel || "") : ""}">
          <input type="text" id="gs-recorded" placeholder="When it was recorded (optional)" value="${editing ? esc(editing.recordedOn || "") : ""}">
          <input type="number" id="gs-order" placeholder="Sort position (optional — lower shows first)" value="${editing && editing.order != null ? esc(editing.order) : ""}">
          <textarea id="gs-desc" rows="3" placeholder="What the talk covers (optional)">${editing ? esc(editing.description || "") : ""}</textarea>
          <div style="display:flex;gap:10px;">
            <button class="admin-btn-sm" onclick="gsSave()">${editing ? "Save changes" : "Publish talk"}</button>
            ${editing ? `<button class="admin-btn-sm ghost" onclick="gsCancelEdit()">Cancel</button>` : ""}
          </div>
        </div>
      </div>
    </div>
  `;
};

window.gsEdit = function (id) {
  gsEditingId = id;
  window.renderGuestSpeakerAdmin();
};

window.gsCancelEdit = function () {
  gsEditingId = null;
  window.renderGuestSpeakerAdmin();
};

window.gsSave = async function () {
  if (!isAdmin(currentUser)) return;
  const val = id => (document.getElementById(id)?.value || "").trim();

  const name = val("gs-name");
  const videoUrl = val("gs-url");
  const notesUrl = val("gs-notes");
  const orderRaw = val("gs-order");

  if (!name) return alert("Enter the speaker's name.");
  if (!videoUrl) return alert("Add the video link.");
  if (!safeUrl(videoUrl)) return alert("The video link needs to start with https://");
  if (notesUrl && !safeUrl(notesUrl)) return alert("The takeaways doc link needs to start with https://");
  if (!gsEmbedUrl(videoUrl) &&
      !confirm("That video link isn't YouTube or Google Drive, so it won't play inside the site — students get a button that opens it in a new tab. Save anyway?")) return;

  const editing = gsEditingId ? gsSpeakers.find(s => s.id === gsEditingId) : null;
  const id = gsEditingId || `speaker-${Date.now()}`;
  const speakerDoc = {
    id, name,
    role: val("gs-role"),
    area: val("gs-area"),
    videoUrl, notesUrl,
    notesLabel: val("gs-notes-label"),
    recordedOn: val("gs-recorded"),
    description: val("gs-desc"),
    order: orderRaw === "" ? null : Number(orderRaw),
    addedAt: editing ? editing.addedAt : new Date().toISOString()
  };

  try {
    await setDoc(doc(db, "guestSpeakers", id), speakerDoc);
    const idx = gsSpeakers.findIndex(s => s.id === id);
    if (idx >= 0) gsSpeakers[idx] = speakerDoc; else gsSpeakers.push(speakerDoc);
    gsSort();
    gsEditingId = null;
    window.renderGuestSpeakerAdmin();
    renderGuestSpeakersTab();
    f4gNotice(editing ? "Talk updated" : "Talk published", `${esc(name)} is live on the Guest Speaker Videos tab.`);
  } catch (e) {
    console.error("Couldn't save that speaker:", e);
    alert("Couldn't save — check the console. A permissions error means you need a Firestore rule for the \"guestSpeakers\" collection.");
  }
};

window.gsDelete = async function (id) {
  if (!isAdmin(currentUser)) return;
  const s = gsSpeakers.find(x => x.id === id);
  if (!confirm(`Remove ${s ? s.name : "this talk"}? The video and the doc themselves aren't touched.`)) return;
  try {
    await deleteDoc(doc(db, "guestSpeakers", id));
    gsSpeakers = gsSpeakers.filter(x => x.id !== id);
    if (gsSelectedId === id) gsSelectedId = null;
    if (gsEditingId === id) gsEditingId = null;
    window.renderGuestSpeakerAdmin();
    renderGuestSpeakersTab();
  } catch (e) {
    console.error("Couldn't delete that speaker:", e);
    alert("Couldn't remove that — check the console.");
  }
};

/* ---------- render the student tab when it's opened ---------- */
// showTab is defined earlier in this same file, so wrapping it here is safe.
const gsPrevShowTab = window.showTab;
window.showTab = function (tabName) {
  gsPrevShowTab(tabName);
  if (tabName === "speakers") renderGuestSpeakersTab();
};

// ========================================================================
// ========================= ADMIN: XP REVIEW + AUDIT LOG =================
// ========================================================================
// Held awards land in "xpReviews" as status "pending". Approving one adds the
// XP (and any lesson completion) to the member and their leaderboard entry in
// a single atomic write; rejecting just closes it. Every decision, and every
// hide / unhide / rebuild, is written to the append-only "auditLog".

let adminReviews = [];
let adminReviewFilter = "pending";
let adminAuditEntries = [];
let adminPendingCount = 0;
let adminPendingAnnounced = false;

const AUDIT_LABELS = {
  approve_xp: "approved held XP",
  reject_xp: "rejected held XP",
  hide_member: "hid a member from the leaderboard",
  unhide_member: "un-hid a member",
  rebuild_leaderboard: "rebuilt the leaderboard"
};
const XP_TYPE_LABELS = {
  video: "Video", article: "Article", activity: "Activity",
  quiz: "Practice questions", exam: "Practice exam", review: "Entry check"
};

async function adminAudit(action, fields = {}) {
  if (!isAdmin(currentUser)) return;
  try {
    const id = xpgRandomId("audit");
    await setDoc(doc(db, "auditLog", id), { id, action, by: currentUser.email, at: new Date().toISOString(), ...fields });
  } catch (e) {
    console.error("Couldn't write the audit log entry:", e);
  }
}

function adminUpdateReviewTab() {
  const btn = document.getElementById("adminReviewTabBtn");
  if (btn) btn.textContent = `Review${adminPendingCount ? ` (${adminPendingCount})` : ""}`;
}

// Runs once when an admin signs in, so a waiting queue doesn't go unnoticed.
async function adminRefreshPendingCount() {
  if (!isAdmin(currentUser)) return;
  try {
    const snap = await getDocs(query(collection(db, "xpReviews"), where("status", "==", "pending")));
    adminPendingCount = snap.size;
    adminUpdateReviewTab();
    if (adminPendingCount && !adminPendingAnnounced) {
      adminPendingAnnounced = true;
      setTimeout(() => f4gNotice(
        "XP waiting for review",
        `${adminPendingCount} held ${adminPendingCount === 1 ? "award is" : "awards are"} waiting under Admin &gt; Review.`
      ), 1500);
    }
  } catch (e) {
    console.error("Couldn't count pending XP reviews — publish the xpReviews Firestore rule:", e);
  }
}

async function adminLoadAudit() {
  try {
    const snap = await getDocs(query(collection(db, "auditLog"), orderBy("at", "desc"), limit(30)));
    adminAuditEntries = snap.docs.map(d => d.data());
  } catch (e) {
    console.error("Couldn't load the audit log — publish the auditLog Firestore rule:", e);
    adminAuditEntries = [];
  }
}

async function adminLoadReviews() {
  const snap = await getDocs(query(collection(db, "xpReviews"), orderBy("createdAt", "desc"), limit(300)));
  adminReviews = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  adminPendingCount = adminReviews.filter(r => r.status === "pending").length;
  adminUpdateReviewTab();
  await adminLoadAudit();
}

async function renderAdminReviewSection() {
  const body = document.getElementById("adminSubtabBody");
  if (!body || !isAdmin(currentUser)) return;
  body.innerHTML = `<div class="admin-empty-state">Loading the review queue...</div>`;

  try {
    await adminLoadReviews();
  } catch (e) {
    console.error("Failed to load XP reviews:", e);
    body.innerHTML = `<div class="admin-empty-state">${icon("alert")} Couldn't load the review queue — publish the new Firestore rules for "xpReviews" and "auditLog" first.</div>`;
    return;
  }
  if (adminActiveSubTab !== "review" || !document.getElementById("adminSubtabBody")) return;
  adminRenderReviewBody();
}

window.adminSetReviewFilter = function(filter) {
  adminReviewFilter = filter;
  adminRenderReviewBody();
};

function adminReviewCardHtml(r) {
  const pending = r.status === "pending";
  const when = r.createdAt ? new Date(r.createdAt).toLocaleString() : "";
  const decided = pending ? "" : ` · <strong>${esc(r.status)}</strong> by ${esc(r.decidedBy || "")}${r.note ? ` — ${esc(r.note)}` : ""}`;
  const buttons = pending ? `
    <button class="admin-btn-sm" onclick="adminDecideReview('${esc(r.id)}', 'approved')">Approve</button>
    <button class="admin-btn-sm danger" onclick="adminDecideReview('${esc(r.id)}', 'rejected')">Reject</button>` : "";

  return `
    <div class="admin-lesson-block">
      <div class="admin-lesson-head">
        <h4>${esc(r.displayName || "DECA Student")} <span style="font-weight:600;color:var(--muted);font-size:12px;">— +${Number(r.xp) || 0} XP</span></h4>
        <div style="display:flex;gap:8px;">${buttons}</div>
      </div>
      <div style="font-size:13px;margin-bottom:6px;">${esc(XP_TYPE_LABELS[r.type] || r.type || "Activity")}: ${esc(r.title || r.lessonId || "")}${r.detail ? ` · ${esc(r.detail)}` : ""}</div>
      <div style="font-size:12px;color:var(--muted);">
        Time spent ${esc(xpgFmt(r.durationSec))}${r.minSec ? ` (expected at least ${esc(xpgFmt(r.minSec))})` : ""}
        · ${esc(r.email || "")} · ${esc(r.chapter || "No chapter")} · ${esc(when)}${decided}
      </div>
      <div style="font-size:12px;margin-top:8px;">${(r.flags || []).map(f => `${icon("alert")} ${esc(f)}`).join("<br>")}</div>
    </div>
  `;
}

function adminRenderReviewBody() {
  const body = document.getElementById("adminSubtabBody");
  if (!body) return;

  const count = s => adminReviews.filter(r => r.status === s).length;
  const filters = [
    ["pending", `Pending (${count("pending")})`],
    ["approved", `Approved (${count("approved")})`],
    ["rejected", `Rejected (${count("rejected")})`],
    ["all", `All (${adminReviews.length})`]
  ];
  const shown = adminReviews.filter(r => adminReviewFilter === "all" || r.status === adminReviewFilter);

  const auditHtml = adminAuditEntries.map(a => `
    <div style="font-size:12px;color:var(--muted);padding:6px 0;border-top:1px solid var(--border, rgba(0,0,0,.08));">
      ${esc(new Date(a.at).toLocaleString())} — ${esc(a.by || "")} ${esc(AUDIT_LABELS[a.action] || a.action)}${a.name ? `: ${esc(a.name)}` : ""}${a.xp ? ` (+${Number(a.xp)} XP)` : ""}${a.title ? ` · ${esc(a.title)}` : ""}${a.note ? ` · "${esc(a.note)}"` : ""}
    </div>`).join("") || `<div style="font-size:12px;color:var(--muted);">No decisions logged yet.</div>`;

  body.innerHTML = `
    <div class="admin-seed-banner">
      <div>XP that looks off — too fast, too many in a row, or a very big day — is held here instead of counting. Nothing is added to the student or the leaderboard until you approve it. The checks and their limits live in the <code>XPG</code> block near the top of script.js.</div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
      ${filters.map(([key, label]) => `<button class="admin-btn-sm ${adminReviewFilter === key ? "" : "ghost"}" onclick="adminSetReviewFilter('${key}')">${esc(label)}</button>`).join("")}
    </div>
    ${shown.map(adminReviewCardHtml).join("") || `<div class="admin-empty-state">Nothing ${adminReviewFilter === "all" ? "here yet" : adminReviewFilter} right now.</div>`}
    <h3 style="margin:28px 0 10px;">Audit log</h3>
    <div class="admin-panel-body">${auditHtml}</div>
  `;
}

async function adminApproveReview(rev) {
  const userRef = doc(db, "users", rev.uid);
  const snap = await getDoc(userRef);
  if (!snap.exists()) throw new Error("That member no longer exists.");
  const u = snap.data();

  const xp = Number(rev.xp) || 0;
  const nowIso = new Date().toISOString();
  const entry = {
    date: String(rev.createdAt || nowIso).slice(0, 10),
    at: nowIso,
    xp,
    lessonId: rev.lessonId,
    type: rev.type,
    durationSec: Number(rev.durationSec) || 0,
    approvedBy: currentUser.email
  };
  if (rev.score != null) entry.score = rev.score;

  const updates = {
    xp: (u.xp || 0) + xp,
    activityLog: [...(u.activityLog || []), entry].slice(-300),
    lastXpAt: serverTimestamp()
  };
  const completeId = rev.payload?.completeLessonId;
  if (completeId && !(u.completedLessons || []).includes(completeId)) {
    updates.completedLessons = [...(u.completedLessons || []), completeId];
  }

  // One atomic write: the member, their leaderboard entry, and the review.
  const batch = writeBatch(db);
  batch.update(userRef, updates);
  batch.set(doc(db, "leaderboard", rev.uid), leaderboardEntryFor({ ...u, ...updates }, rev.uid));
  batch.update(doc(db, "xpReviews", rev.id), {
    status: "approved", decidedBy: currentUser.email, decidedAt: nowIso, note: ""
  });
  await batch.commit();
}

window.adminDecideReview = async function(id, decision) {
  if (!isAdmin(currentUser)) return;
  const rev = adminReviews.find(r => r.id === id);
  if (!rev || rev.status !== "pending") return;

  let note = "";
  if (decision === "rejected") {
    const answer = prompt(`Reject +${Number(rev.xp) || 0} XP for ${rev.displayName || "this member"}? Add a reason (optional):`, "");
    if (answer === null) return;
    note = answer.trim().slice(0, 200);
  }

  try {
    if (decision === "approved") {
      await adminApproveReview(rev);
    } else {
      await updateDoc(doc(db, "xpReviews", id), {
        status: "rejected", decidedBy: currentUser.email, decidedAt: new Date().toISOString(), note
      });
    }
    Object.assign(rev, { status: decision, decidedBy: currentUser.email, decidedAt: new Date().toISOString(), note });
    adminPendingCount = adminReviews.filter(r => r.status === "pending").length;
    adminUpdateReviewTab();

    await adminAudit(decision === "approved" ? "approve_xp" : "reject_xp", {
      reviewId: rev.id, uid: rev.uid, name: rev.displayName || "",
      xp: Number(rev.xp) || 0, title: rev.title || "", note
    });
    await adminLoadAudit();
    adminRenderReviewBody();
    if (document.getElementById("leaderboard")?.classList.contains("active")) renderLeaderboard();
  } catch (e) {
    console.error("Couldn't record that decision:", e);
    alert("Couldn't save that decision — check the console.");
  }
};

/* ---------- per-member activity, with time spent ---------- */
function adminLessonLabel(id) {
  if (String(id).startsWith("exam-")) {
    const course = courses.find(c => `exam-${c.id}` === id);
    return course ? `${course.title} practice exam` : id;
  }
  if (id === "prepared-event-check") return "Prepared event entry check";
  const found = findLessonById(id);
  return found ? `${stripUnitSuffix(found.lesson.title)} — ${found.course.title}` : String(id || "");
}

window.adminShowMemberActivity = function(uid) {
  const box = document.getElementById("adminMemberActivity");
  const m = adminMembersCache.get(uid);
  if (!box || !m) return;

  const all = m.activityLog || [];
  const log = all.slice().reverse().slice(0, 60);
  const today = new Date().toISOString().slice(0, 10);
  const todayXp = all.filter(e => e.date === today).reduce((sum, e) => sum + (e.xp || 0), 0);

  const rows = log.map(e => `
    <div class="admin-members-row">
      <span>${esc(e.at ? new Date(e.at).toLocaleString() : e.date || "")}</span>
      <span>${esc(adminLessonLabel(e.lessonId))}</span>
      <span>${esc(XP_TYPE_LABELS[e.type] || e.type || "")}${e.approvedBy ? " (approved)" : ""}</span>
      <span>+${Number(e.xp) || 0}</span>
      <span>${e.durationSec != null ? esc(xpgFmt(e.durationSec)) : "—"}</span>
      <span>${e.score != null ? esc(e.score) + "%" : "—"}</span>
    </div>`).join("");

  box.innerHTML = `
    <div class="admin-lesson-block">
      <div class="admin-lesson-head">
        <h4>${esc(m.displayName || "DECA Student")} — recent activity</h4>
        <button class="admin-btn-sm ghost" onclick="document.getElementById('adminMemberActivity').innerHTML = ''">Close</button>
      </div>
      <div style="font-size:12px;color:var(--muted);">
        ${todayXp} XP logged today · showing the latest ${log.length} of ${all.length} entries (the log keeps the most recent 300).
        Entries from before this update have no time recorded.
      </div>
    </div>
    <div class="admin-members-table" style="margin-bottom:24px;">
      <div class="admin-members-row admin-members-head">
        <span>When</span><span>What</span><span>Type</span><span>XP</span><span>Time spent</span><span>Score</span>
      </div>
      ${rows || `<div class="admin-empty-state">No activity logged yet.</div>`}
    </div>
  `;
  box.scrollIntoView({ behavior: "smooth", block: "start" });
};




