// FARM4GLASS: role-based membership (Scholar / Leader / Mentor)
// Choice: users/{uid}/activities/membership. Mentor approvals: siteConfig/mentors (admin-only write).
import { getApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, getDocs, collection }
  from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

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
// [tab id, sidebar label, minimum level, topics]
const SECTIONS = [
  ["chapterLeadership", "Chapter Leadership", 2, ["MiniCon and conference planning", "Chapter meeting planning",
    "Fundraising and sponsorship", "Chapter marketing and social media", "Member recruitment and engagement",
    "Officer team development", "Planning templates and calendars"]],
  ["advisorResources", "Advisor Resources", 3, ["Advisor onboarding", "Chapter management",
    "Officer selection and transition", "Annual chapter planning", "Budgeting and financial management",
    "Student leadership development", "Advisor-specific DECA resources"]]
];
let me = null, mentors = { uids: [], declined: {} };

const pending = () => me?.role === "mentor" && !mentors.uids.includes(auth.currentUser.uid);
const effective = () => pending() ? "scholar" : me?.role || "scholar";
const level = () => isAdmin() ? 3 : ROLES[effective()][2];

document.head.insertAdjacentHTML("beforeend", `<style>
  .mb-card{background:#fff;border-radius:22px;border-left:5px solid #167db5;box-shadow:0 14px 38px rgba(15,95,140,.12);padding:20px 24px;margin-bottom:24px}
  .mb-card h3{margin-bottom:6px}.mb-card p{color:#4a6c8c;font-size:14px;line-height:1.5;margin-bottom:12px}
  .mb-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}
  .mb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}
  .mb-grid .mb-card{margin:0}
  .mb-over{position:fixed;inset:0;z-index:9700;background:rgba(10,26,43,.6);display:flex;overflow:auto;padding:16px}
  .mb-box{margin:auto;width:100%;max-width:460px;background:#fff;border-radius:24px;padding:28px}
  .mb-opt{display:flex;gap:12px;border:2px solid #e2e8f0;border-radius:14px;padding:12px;margin-bottom:8px;cursor:pointer}
  .mb-opt:has(:checked){border-color:#167db5;background:#f0f9ff}.mb-opt small{display:block;color:#64748b}
  .mb-box input[type=text]{width:100%;padding:12px;margin:6px 0;border:2px solid #e2e8f0;border-radius:12px;font:inherit;font-size:16px}
</style>`);

function build() {
  if ($("mbCard")) return;
  const nav = document.querySelector("#portal .sidebar-nav");
  SECTIONS.forEach(([id, label, , topics]) => {
    nav.insertBefore(Object.assign(document.createElement("button"), {
      id: `nav-${id}`, className: "nav-btn hidden", textContent: label, onclick: () => window.showTab(id)
    }), $("nav-advisor"));
    $("mainContent").insertAdjacentHTML("beforeend", `<div id="${id}" class="tab-content hidden"><h1>${label}</h1>
      <p class="page-sub">Guides are on the way.</p><div class="mb-grid">${topics.map(t =>
      `<div class="mb-card"><h3>${t}</h3><p>Coming soon</p></div>`).join("")}</div></div>`);
  });
  document.querySelector("#dashboard .dash-header").insertAdjacentHTML("afterend", `<div id="mbCard"></div>`);
  document.querySelector("#profile .profile-card").insertAdjacentHTML("afterend", `<div id="mbProfile"></div>`);
}

function render() {
  build();
  SECTIONS.forEach(([id, , min]) => {
    $(`nav-${id}`).classList.toggle("hidden", level() < min);
    if (level() < min && $(id).classList.contains("active")) window.showTab("dashboard");
  });
  const links = [["courses", "Courses"], ["roleplays", "Roleplays"], ["planner", "Study Planner"],
    ...SECTIONS.filter(s => level() >= s[2])];
  $("mbCard").innerHTML = `<div class="mb-card"><h3>${ROLES[effective()][0]} dashboard</h3>
    ${me && pending() ? `<p>Your Farm Mentor request is waiting for approval. You have Scholar access for now.</p>` : ""}
    <div class="mb-row">${links.map(([id, label]) =>
      `<button class="admin-btn-sm" data-tab="${id}">${label}</button>`).join("")}</div></div>`;
  $("mbCard").querySelectorAll("[data-tab]").forEach(b => b.onclick = () => window.showTab(b.dataset.tab));
  $("mbProfile").innerHTML = `<div class="mb-card"><h3>Membership: ${ROLES[effective()][0]}</h3>
    <p>${esc([me?.school, me?.chapter].filter(Boolean).join(" · ") || "No school or chapter added yet.")}</p>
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
    <input type="text" name="school" placeholder="School" maxlength="80" required value="${esc(me?.school)}">
    <input type="text" name="chapter" placeholder="DECA chapter" maxlength="80" required value="${esc(me?.chapter)}">
    <p class="mb-err" role="alert"></p>
    <div class="mb-row"><button class="btn-primary">Save</button>
    <button type="button" class="admin-btn-sm ghost" data-close ${canClose ? "" : "hidden"}>Cancel</button></div></form>`;
  document.body.appendChild(el);
  const form = el.querySelector("form"), close = el.querySelector("[data-close]");
  close.onclick = () => el.remove();
  form.onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(form), user = auth.currentUser;
    const next = { role: f.get("role"), school: f.get("school").trim(), chapter: f.get("chapter").trim(),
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
    list.innerHTML = rows.map(u => `<div class="mb-row"><span>${esc(u.displayName)} (${esc(u.email)}) · ${esc(u.m?.school)}</span>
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
