// FARM4GLASS: role-based membership (Scholar / Leader / Mentor)
// Choice: users/{uid}/activities/membership. Mentor approvals: siteConfig/mentors (admin-only write).
import { getApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, getDocs, collection }
  from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

import { openMinicon } from "./minicon.js";

const auth = getAuth(getApp()), db = getFirestore(getApp());
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const isAdmin = () => auth.currentUser?.email === "farm4glass@gmail.com";
const ref = uid => doc(db, "users", uid, "activities", "membership");
const mentorsRef = doc(db, "siteConfig", "mentors");
const ROLES = {
  scholar: ["Farm Scholar", "DECA members and competitors", 1],
  leader: ["Farm Leader", "Chapter officers and student leaders", 2],
  mentor: ["Farm Mentor", "Chapter advisors (needs approval)", 3]
};
// [tab id, label, minimum level, intro, [topic, description]]
const SECTIONS = [
  ["leadershipResources", "Leadership Resources", 2, "Grow your officer team and your members.", [
    ["Officer team development", "Set roles, run officer meetings and work as one team."],
    ["Member recruitment and engagement", "Bring new members in and keep them involved."],
    ["MiniCon and conference planning", "Step-by-step guide with editable templates.", "minicon"]]],
  ["chapterResources", "Chapter Resources", 2, "Everything for running your chapter day to day.", [
    ["Chapter meetings", "Plan agendas and activities people show up for."],
    ["Fundraising and sponsorship", "Raise money and reach out to sponsors."],
    ["Marketing and social media", "Promote your chapter and events."],
    ["Templates and calendars", "Map out your chapter year."]]],
  ["advisorResources", "Advisor Resources", 3, "Support for DECA chapter advisors.", [
    ["Advisor onboarding", "Getting started as an advisor."],
    ["Chapter management", "Oversee chapter operations."],
    ["Officer selection and transition", "Choose officers and hand off roles."],
    ["Annual planning", "Set the year's goals and timeline."],
    ["Budgeting and finance", "Manage chapter money."],
    ["Student leadership development", "Coach your student leaders."],
    ["Advisor DECA resources", "DECA materials for advisors."]]]
];
const SCHOLAR = ["courses", "roleplays", "practiceExams", "planner", "speakers", "challenge", "krillion", "games"];
const cards = (topics, tab) => `<div class="mb-grid">${topics.map(([t, d, page]) =>
  `<button type="button" class="mb-tile" ${page || tab ? `data-tab="${page || tab}"` : "disabled"}><b>${t}</b><span>${d}</span><em>${page ? "Open guide" : "Coming soon"}</em></button>`).join("")}</div>`;
const hero = (title, text) => `<div class="mb-hero"><h2>${title}</h2><p>${text}</p></div>`;
let me = null, mentors = { uids: [], declined: {} };

const pending = () => me?.role === "mentor" && !mentors.uids.includes(auth.currentUser.uid);
const effective = () => pending() ? "scholar" : me?.role || "scholar";
const level = () => isAdmin() ? 3 : ROLES[effective()][2];

document.head.insertAdjacentHTML("beforeend", `<style>
  .mb-card{background:#fff;border-radius:22px;border-left:5px solid #167db5;box-shadow:0 14px 38px rgba(15,95,140,.12);padding:20px 24px;margin-bottom:24px}
  .mb-card h3{margin-bottom:6px}.mb-card p{color:#4a6c8c;font-size:14px;line-height:1.5;margin-bottom:12px}
  .mb-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}
  .mb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}
  .mb-hero{background:linear-gradient(135deg,#0a1a2b,#167db5);color:#fff;border-radius:24px;padding:30px 32px;margin-bottom:18px}
  .mb-hero h2{font-size:30px;margin-bottom:6px;color:#fff}.mb-hero p{opacity:.9}
  #mbCard{margin-bottom:24px}
  .mb-h{margin:22px 0 12px;font-size:20px}
  .mb-tile{display:flex;flex-direction:column;gap:8px;text-align:left;font:inherit;background:#fff;border:1px solid #e2e8f0;border-top:5px solid #167db5;border-radius:18px;padding:20px;box-shadow:0 10px 28px rgba(15,95,140,.1);color:#0a1a2b;cursor:pointer}
  .mb-tile:disabled{cursor:default}.mb-tile:not(:disabled):hover{transform:translateY(-4px)}
  .mb-tile b{font-size:17px}.mb-tile span{font-size:13.5px;color:#4a6c8c;line-height:1.5}
  .mb-tile em{font-style:normal;font-size:11px;font-weight:800;color:#92400e;background:#fef3c7;border-radius:99px;padding:3px 10px;align-self:flex-start}
  .mb-over{position:fixed;inset:0;z-index:9700;background:rgba(10,26,43,.6);display:flex;overflow:auto;padding:16px}
  .mb-box{margin:auto;width:100%;max-width:460px;background:#fff;border-radius:24px;padding:28px}
  .mb-opt{display:flex;gap:12px;border:2px solid #e2e8f0;border-radius:14px;padding:12px;margin-bottom:8px;cursor:pointer}
  .mb-opt:has(:checked){border-color:#167db5;background:#f0f9ff}.mb-opt small{display:block;color:#64748b}
  .mb-box input[type=text]{width:100%;padding:12px;margin:6px 0;border:2px solid #e2e8f0;border-radius:12px;font:inherit;font-size:16px}
</style>`);

function group(id, label) {
  const g = document.createElement("div");
  g.className = "nav-group"; g.id = id;
  g.innerHTML = `<button type="button" class="nav-group-btn" aria-expanded="false">${label}
    <svg class="nav-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
    <div class="nav-sub"><div class="nav-sub-inner"></div></div>`;
  const btn = g.firstElementChild;
  btn.onclick = () => btn.setAttribute("aria-expanded", g.classList.toggle("open"));
  document.querySelector("#portal .sidebar-nav").insertBefore(g, $("group-profile"));
  return g;
}

function build() {
  if ($("mbCard")) return;
  const scholar = group("group-scholar", "Farm Scholar"), leader = group("group-leader", "Farm Leader"),
    mentor = group("group-mentor", "Farm Mentor");
  // Move the existing buttons, so their ids and clicks keep working.
  SCHOLAR.forEach(t => {
    const b = $(`nav-${t}`);
    if (b) { b.classList.add("nav-sub-btn"); scholar.querySelector(".nav-sub-inner").appendChild(b); }
  });
  ["group-practice", "group-play"].forEach(id => $(id)?.style.setProperty("display", "none"));
  scholar.firstElementChild.click();
  SECTIONS.forEach(([id, label, min, intro, topics]) => {
    (min === 2 ? leader : mentor).querySelector(".nav-sub-inner").appendChild(Object.assign(document.createElement("button"), {
      id: `nav-${id}`, type: "button", className: "nav-btn nav-sub-btn", textContent: label, onclick: () => window.showTab(id)
    }));
    $("mainContent").insertAdjacentHTML("beforeend",
      `<div id="${id}" class="tab-content hidden">${hero(label, intro)}${cards(topics)}</div>`);
  });
  document.querySelector("#dashboard .dash-header").insertAdjacentHTML("afterend", `<div id="mbCard"></div>`);
  document.querySelector("#profile .profile-card").insertAdjacentHTML("afterend", `<div id="mbProfile"></div>`);
}

function render() {
  build();
  $("group-leader").style.display = level() >= 2 ? "" : "none";
  $("group-mentor").style.display = level() >= 3 ? "" : "none";
  SECTIONS.forEach(([id, , min]) => {
    $(`nav-${id}`).classList.remove("hidden");
    if (level() < min && ($(id).classList.contains("active") || $("minicon")?.classList.contains("active"))) window.showTab("dashboard");
  });
  const wait = me && pending() ? " Your Farm Mentor request is waiting for approval." : "";
  const text = ["Courses and practice for your next competition.", "Lead your team and run your chapter.",
    "Guide your officers and support your chapter."][level() - 1];
  $("mbCard").innerHTML = hero(`${ROLES[isAdmin() ? "mentor" : effective()][0]} dashboard`, text + wait)
    + SECTIONS.filter(x => level() >= x[2]).map(([id, label, , , topics]) =>
      `<h3 class="mb-h">${label}</h3>${cards(topics, id)}`).join("");
  $("mbCard").querySelectorAll("[data-tab]").forEach(b => b.onclick = () => window.showTab(b.dataset.tab));
  document.querySelectorAll('[data-tab="minicon"]').forEach(b => b.onclick = openMinicon);
  $("mbProfile").innerHTML = `<div class="mb-card"><h3>Membership: ${ROLES[effective()][0]}</h3>
    <p>${esc(me?.chapter || "No DECA chapter added yet.")}</p>
    <div class="mb-row"><button class="admin-btn-sm" id="mbChange">Change membership</button>
    ${isAdmin() ? `<button class="admin-btn-sm ghost" id="mbReview">Review mentor requests</button>` : ""}</div>
    <div id="mbList"></div></div>`;
  $("mbChange").onclick = () => choose(true);
  if (isAdmin()) $("mbReview").onclick = review;
}

function choose(canClose) {
  document.querySelector(".mb-over")?.remove();
  const el = Object.assign(document.createElement("div"), { className: "mb-over" });
  el.innerHTML = `<form class="mb-box"><h2>Choose your membership</h2>
    ${Object.entries(ROLES).map(([k, [name, who]]) => `<label class="mb-opt">
      <input type="radio" name="role" value="${k}" ${(me?.role || "scholar") === k ? "checked" : ""}>
      <span><b>${name}</b><small>${who}</small></span></label>`).join("")}
    <input type="text" name="chapter" placeholder="School / DECA chapter" maxlength="80" required value="${esc(me?.chapter || me?.school)}">
    <p class="mb-err" role="alert"></p>
    <div class="mb-row"><button class="btn-primary">Save</button>
    <button type="button" class="admin-btn-sm ghost" data-close ${canClose ? "" : "hidden"}>Cancel</button></div></form>`;
  document.body.appendChild(el);
  const form = el.querySelector("form"), close = el.querySelector("[data-close]");
  close.onclick = () => el.remove();
  form.onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(form), user = auth.currentUser;
    const next = { role: f.get("role"), chapter: f.get("chapter").trim(),
      updatedAt: new Date().toISOString() };
    try {
      await setDoc(ref(user.uid), next);
      me = next; el.remove(); render();
    } catch (err) {
      console.error(err);
      el.querySelector(".mb-err").textContent = "Couldn't save. Please try again.";
      close.hidden = false;
    }
  };
}

// Admin only: reads one membership doc per user, so it runs on click.
async function review() {
  const list = $("mbList");
  list.textContent = "Loading...";
  try {
    mentors = { ...mentors, ...(await getDoc(mentorsRef)).data() };
    const users = (await getDocs(collection(db, "users"))).docs;
    const rows = (await Promise.all(users.map(async u => ({ id: u.id, ...u.data(), m: (await getDoc(ref(u.id))).data() }))))
      .filter(u => mentors.uids.includes(u.id) || (u.m?.role === "mentor" && mentors.declined[u.id] !== u.m.updatedAt));
    list.innerHTML = rows.map(u => `<div class="mb-row"><span>${esc(u.displayName)} (${esc(u.email)}) · ${esc(u.m?.chapter)}</span>
      ${mentors.uids.includes(u.id) ? `<button class="admin-btn-sm danger" data-id="${u.id}" data-do="no">Remove mentor</button>`
        : `<button class="admin-btn-sm" data-id="${u.id}" data-do="yes">Approve</button>
           <button class="admin-btn-sm ghost" data-id="${u.id}" data-do="no">Decline</button>`}</div>`).join("")
      || "<p>No mentor requests.</p>";
    list.querySelectorAll("[data-do]").forEach(b => b.onclick = async () => {
      const id = b.dataset.id, yes = b.dataset.do === "yes";
      const next = { uids: mentors.uids.filter(x => x !== id), declined: { ...mentors.declined } };
      if (yes) next.uids.push(id);
      else next.declined[id] = rows.find(u => u.id === id).m?.updatedAt || "";
      try { await setDoc(mentorsRef, next); mentors = next; review(); }
      catch (err) { console.error(err); alert("Couldn't save that."); }
    });
  } catch (err) {
    console.error(err);
    list.textContent = "Couldn't load requests. Check the console.";
  }
}

onAuthStateChanged(auth, async user => {
  me = null; mentors = { uids: [], declined: {} };
  document.querySelector(".mb-over")?.remove();
  if (!user) return;
  try {
    const [mine, list] = await Promise.all([getDoc(ref(user.uid)), getDoc(mentorsRef)]);
    me = mine.data() || null;
    mentors = { ...mentors, ...list.data() };
  } catch (e) { return console.error("membership:", e); }
  if (auth.currentUser?.uid !== user.uid) return;
  render();
  if (!me) choose(false);
});
