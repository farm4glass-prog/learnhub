// =========================================================================
// FARM4GLASS — Badge tooltips + Farm Closet
// Loads after script.js (like advisor.js). No edits to script.js needed.
//   - Badge hover text matches the real badge rules in script.js.
//   - Tokens: 1 per XP earned. Spending never lowers XP or level.
//   - Purchases save to Firestore at users/{uid}/closet/state (needs the rule
//     in the instructions), with localStorage as a backup if the write fails.
// =========================================================================
import { getApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

const app = getApp(); //hi
const auth = getAuth(app);
const db = getFirestore(app);

// ---------- badges (names + rules copied from BADGES in script.js) ----------
const BADGE_HELP = {
  "first hay bale":     "Complete your first lesson.",
  "barn burner":        "Reach a 3-day study streak.",
  "monthly moo":        "Earn 500 XP.",
  "top rooster":        "Complete 10 lessons.",
  "harvest hero":       "Finish every unit in any one course.",
  "field hand":         "Complete your first quiz.",
  "ranch legend":       "Earn 1,000 XP.",
  "top of the pasture": "Reach a 7-day study streak."
};
const BADGE_FALLBACK = "Keep learning to unlock this badge.";

// ---------- shop ----------
const SLOTS = { hat: "Hats", face: "Faces", neck: "Neck", scene: "Scenes" };
const ITEMS = [
  { id: "cap",     slot: "hat",   e: "🧢", n: "Ball Cap",      p: 40 },
  { id: "straw",   slot: "hat",   e: "👒", n: "Straw Hat",     p: 50 },
  { id: "tophat",  slot: "hat",   e: "🎩", n: "Top Hat",       p: 90 },
  { id: "grad",    slot: "hat",   e: "🎓", n: "Grad Cap",      p: 150 },
  { id: "crown",   slot: "hat",   e: "👑", n: "Golden Crown",  p: 400 },
  { id: "glasses", slot: "face",  e: "👓", n: "Study Glasses", p: 50 },
  { id: "shades",  slot: "face",  e: "🕶️", n: "Cool Shades",   p: 90 },
  { id: "scarf",   slot: "neck",  e: "🧣", n: "Cozy Scarf",    p: 70 },
  { id: "medal",   slot: "neck",  e: "🏅", n: "Gold Medal",    p: 250 },
  { id: "sun",     slot: "scene", e: "🌻", n: "Sunflowers",    p: 100, e2: "🌻" },
  { id: "rain",    slot: "scene", e: "🌈", n: "Rainbow",       p: 150, e2: "🌈" },
  { id: "stars",   slot: "scene", e: "⭐", n: "Starry Sky",    p: 250, e2: "⭐", bg: "linear-gradient(#1b2650,#3a3f7a)" }
];
// matches ANIMALS in script.js: Chick, Duckling, Sheep, Pig, Bee, Cow, Goat
const ANIMAL_EMOJI = [["duck","🦆"],["chick","🐥"],["sheep","🐑"],["pig","🐖"],["bee","🐝"],["cow","🐄"],["goat","🐐"]];

const $ = (s) => document.querySelector(s);
const animalEmoji = () => {
  const n = ($("#acName")?.textContent || "").toLowerCase();
  return (ANIMAL_EMOJI.find(([k]) => n.includes(k)) || [0, "🐐"])[1];
};
// #acXP is set directly by script.js (the stat cards count up, so they lag)
const totalXP = () => parseInt(($("#acXP")?.textContent || "0").replace(/[^\d]/g, ""), 10) || 0;

// ---------- state ----------
const blank = () => ({ owned: [], equipped: {}, spent: 0 });
let state = blank(), uid = null, loaded = false, tabSel = "hat", saveFailed = false;

const localKey = () => `f4g_closet_${uid}`;
function clean(s) {
  const out = blank();
  if (s && typeof s === "object") {
    out.owned = (s.owned || []).filter((id) => ITEMS.some((i) => i.id === id));
    out.spent = Math.max(0, Number(s.spent) || 0);
    ITEMS.forEach((i) => { if (s.equipped?.[i.slot] === i.id && out.owned.includes(i.id)) out.equipped[i.slot] = i.id; });
  }
  return out;
}
async function loadState() {
  if (!uid) return;
  let remote = null, local = null;
  try { local = JSON.parse(localStorage.getItem(localKey()) || "null"); } catch {}
  try {
    const snap = await getDoc(doc(db, "users", uid, "closet", "state"));
    if (snap.exists()) remote = snap.data();
  } catch (e) { console.error("Couldn't read the closet — publish the users/{uid}/closet rule:", e); }
  // whichever copy was saved later wins (covers a failed Firestore write)
  const pick = remote && (!local || (remote.updatedAt || "") >= (local.updatedAt || "")) ? remote : (local || remote);
  state = clean(pick);
  loaded = true;
  refresh();
  if (pick === local && local && (!remote || (local.updatedAt || "") > (remote.updatedAt || ""))) persist();
}
async function persist() {
  if (!uid) return;
  const data = { ...state, updatedAt: new Date().toISOString() };
  try { localStorage.setItem(localKey(), JSON.stringify(data)); } catch {}
  try {
    await setDoc(doc(db, "users", uid, "closet", "state"), data);
    saveFailed = false;
  } catch (e) {
    console.error("Couldn't save the closet to Firestore:", e);
    saveFailed = true;
  }
  if ($("#closet")?.classList.contains("active")) renderCloset();
}
const balance = () => Math.max(0, totalXP() - state.spent);

// ---------- avatar ----------
function avatarHTML(small) {
  const eq = (slot) => ITEMS.find((i) => i.id === state.equipped[slot]);
  const sc = eq("scene"), hat = eq("hat"), face = eq("face"), neck = eq("neck");
  return `<div class="f4g-avatar${small ? " sm" : ""}" style="${sc?.bg ? "background:" + sc.bg : ""}">
    ${sc ? `<span class="sc a">${sc.e2}</span><span class="sc b">${sc.e2}</span>` : ""}
    <span class="an">${animalEmoji()}</span>
    ${neck ? `<span class="it neck">${neck.e}</span>` : ""}
    ${face ? `<span class="it face">${face.e}</span>` : ""}
    ${hat ? `<span class="it hat">${hat.e}</span>` : ""}</div>`;
}
function mountMini() {
  const host = $("#dashAnimalCard .ac-left");
  if (!host) return;
  host.querySelector(":scope > .f4g-avatar")?.remove();
  host.insertAdjacentHTML("afterbegin", avatarHTML(true));
}

// ---------- closet tab ----------
function toast(msg) {
  const t = document.createElement("div");
  t.className = "fc-toast"; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 1800);
}
function renderCloset() {
  const root = $("#closetContent");
  if (!root) return;
  if (!loaded) { root.innerHTML = `<div class="admin-empty-state">Loading your closet...</div>`; return; }
  const items = ITEMS.filter((i) => i.slot === tabSel);
  root.innerHTML = `
    <div class="fc-top">
      <div class="fc-panel">
        ${avatarHTML(false)}
        <div class="fc-coins">${balance().toLocaleString()} <small>Farm Tokens</small></div>
        <p class="fc-note">You earn 1 token for every XP point. Spending tokens never lowers your XP or your level.</p>
        ${saveFailed ? `<p class="fc-saved">Couldn't sync to your account — saved on this device for now.</p>` : ""}
      </div>
      <div class="fc-panel">
        <div class="fc-tabs">${Object.entries(SLOTS).map(([k, v]) =>
          `<button class="fc-tab${k === tabSel ? " on" : ""}" data-tab="${k}">${v}</button>`).join("")}</div>
        <div class="fc-grid">${items.map((i) => {
          const own = state.owned.includes(i.id), on = state.equipped[i.slot] === i.id;
          return `<button class="fc-item${on ? " eq" : ""}${!own && balance() < i.p ? " cant" : ""}" data-item="${i.id}">
            <span class="em">${i.e}</span><span class="nm">${i.n}</span>
            <span class="st">${on ? "Wearing (tap to remove)" : own ? "Owned (tap to wear)" : i.p + " tokens"}</span></button>`;
        }).join("")}</div>
      </div>
    </div>`;
  root.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => { tabSel = b.dataset.tab; renderCloset(); });
  root.querySelectorAll("[data-item]").forEach((b) => b.onclick = () => {
    const it = ITEMS.find((x) => x.id === b.dataset.item);
    if (!state.owned.includes(it.id)) {
      if (balance() < it.p) return toast(`You need ${it.p - balance()} more tokens`);
      state.owned.push(it.id); state.spent += it.p; state.equipped[it.slot] = it.id;
      toast(`${it.n} is yours!`);
    } else if (state.equipped[it.slot] === it.id) delete state.equipped[it.slot];
    else state.equipped[it.slot] = it.id;
    renderCloset(); mountMini(); persist();
  });
}
function refresh() {
  mountMini();
  if ($("#closet")?.classList.contains("active")) renderCloset();
}

// ---------- badge tooltips ----------
const tip = document.createElement("div");
tip.className = "f4g-tip";
document.body.appendChild(tip);

function badgeEl(t) {
  const c = t.closest?.("#dashBadges, #profileBadges");
  if (!c) return null;
  let el = t;
  while (el.parentElement && el.parentElement !== c) el = el.parentElement;
  return el.parentElement === c ? el : null;
}
function showTip(el) {
  // script.js puts the rule in a native title on the profile page; take it over so it doesn't show twice
  if (el.title) { el.dataset.help = el.title; el.removeAttribute("title"); }
  const name = (el.querySelector(".badge-name, .badge-name-lg")?.textContent || el.textContent).trim();
  const help = BADGE_HELP[name.toLowerCase()] || el.dataset.help || BADGE_FALLBACK;
  const locked = !!el.querySelector(".locked");
  tip.innerHTML = `<b>${name}</b>${help}<br><span class="st ${locked ? "off" : "on"}">${locked ? "Not unlocked yet" : "Unlocked"}</span>`;
  tip.classList.add("show");
  const r = el.getBoundingClientRect(), w = tip.offsetWidth;
  tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
  const above = r.top - tip.offsetHeight - 10;
  tip.style.top = (above > 8 ? above : r.bottom + 10) + "px";
}
document.addEventListener("mouseover", (e) => { const b = badgeEl(e.target); b ? showTip(b) : tip.classList.remove("show"); });
document.addEventListener("click", (e) => { const b = badgeEl(e.target); b ? showTip(b) : tip.classList.remove("show"); });
document.addEventListener("scroll", () => tip.classList.remove("show"), true);

// ---------- wiring ----------
(function wire() {
  if (typeof window.showTab !== "function") return setTimeout(wire, 150);
  const orig = window.showTab;
  window.showTab = function (tab, ...rest) {
    const r = orig.call(this, tab, ...rest);
    if (tab === "closet") renderCloset();
    if (tab === "dashboard") mountMini();
    return r;
  };
})();

["#acXP", "#acName"].forEach((s) => {
  const el = $(s);
  if (el) new MutationObserver(refresh).observe(el, { childList: true, characterData: true, subtree: true });
});

onAuthStateChanged(auth, (user) => {
  uid = user ? user.uid : null;
  loaded = false; state = blank();
  if (uid) loadState();
});
