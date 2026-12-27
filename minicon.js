// FARM4GLASS: MiniCon guide page. Links are saved in siteConfig/minicon (admin-only write).
import { getApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

const auth = getAuth(getApp()), db = getFirestore(getApp()), ref = () => doc(db, "siteConfig", "minicon");
const STEPS = [
  ["1. Check for interest", ["Find out whether enough students, advisors, judges and volunteers are interested. “Enough” depends on your chapter's size and whether you expect 50 people or over 300."], []],
  ["2. Make an action plan", ["Don't skip this: it causes problems later.", "Date: allow enough time to prepare.",
    "Venue and capacity: usually a school.", "Budget and funding: chapter funds, grants, donations or a student fee.",
    "Registration: Google Forms work well for students, judges and volunteers.",
    "Judges: consider limiting competitors to first-year members, with knowledgeable juniors and seniors judging.",
    "Volunteers and officers: how many you need and what each does.", "Marketing: ask your marketing officer to promote it on socials.",
    "Food: for a long event, consider including it in the ticket.",
    "Events and rotations: start with roleplays and testing, since written events add complexity. Decide whether groups rotate.",
    "Training and writing: who prepares competitors, roleplays and tests.", "Schedule and awards: set the agenda and order glass awards and medals early."],
    ["Action_Plan"]],
  ["11–6 weeks before", ["Invite chapters and track them. Require an advisor from each.", "Build your forms and order awards."],
    ["Chapter_Contacts", "Form_Questions"]],
  ["5–3 weeks before", ["Open registration and track payments.", "Book the venue, train competitors, and write roleplays and tests.", "Plan the workshop."],
    ["Registration_Tracking", "Training_Plan", "Workshop_Script_and_Agenda"]],
  ["2–1 weeks before", ["Set rotations and roles.", "Make scoring forms and QR codes. Print judge materials, scripts and name tags.",
    "Send reminder emails. Test your score tracker with made-up scores."],
    ["Master_Volunteer_Grid", "Volunteer_Duties", "Officer_Shift_SignUp", "Volunteer_Instructions", "Judge_Schedule",
     "Judge_Scoring_Guide", "Proctor_and_Lead_Scripts", "Announcement_Emails", "Master_Tracker"]],
  ["Event day", ["Check everyone in.", "Run judge orientation, rotations, tabulation and awards."], ["Check-In_Instructions", "Judge_Orientation"]],
  ["Afterward", ["Double-check results, send feedback and certificates, submit receipts, and delete student data you no longer need."], []]
];
let links = {};

function draw() {
  const el = document.getElementById("minicon");
  el.innerHTML = `<div class="mb-hero"><img src="Farm4Glass logo.jpg" alt="Farm4Glass" width="64" style="border-radius:50%">
    <h2>How to run a DECA MiniCon</h2><p>Each button makes your own copy of the Google Doc or Sheet. Replace every [bracketed] item; sample dates, times and fees are only examples.</p></div>
    <div class="mb-card"><p><b>Protect student information.</b> Keep filled-in trackers private, share them only with people who need them, and never post names, emails, phone numbers or scores publicly. Follow your school's and advisor's rules.</p></div>
    ${STEPS.map(([title, items, files]) => `<div class="mb-card"><h3>${title}</h3>
      <ul style="margin:8px 0 8px 20px;line-height:1.7">${items.map(i => `<li>${i}</li>`).join("")}</ul>
      <div class="mb-row">${files.map(f => { const name = f.replace(/_/g, " ").replace("SignUp", "Sign-Up"), url = links[`${f}_TEMPLATE`];
        return url ? `<a class="admin-btn-sm" style="text-decoration:none" target="_blank" rel="noopener" href="${url}">${name}</a>`
          : `<button class="admin-btn-sm" disabled style="opacity:.5">${name} (coming soon)</button>`; }).join("")}</div></div>`).join("")}
    `;
}

// Admin panel form: one link box per resource.
async function adminForm() {
  if (auth.currentUser?.email !== "farm4glass@gmail.com") return;
  let box = document.getElementById("mcAdmin");
  if (!box) {
    box = Object.assign(document.createElement("div"), { id: "mcAdmin", className: "widget" });
    box.style.marginTop = "24px";
    document.getElementById("admin").appendChild(box);
  }
  box.textContent = "Loading MiniCon links...";
  try { links = (await getDoc(ref())).data() || {}; }
  catch (e) { console.error(e); box.textContent = "Couldn't load MiniCon links. Reopen Admin to retry."; return; }
  box.innerHTML = `<h3>MiniCon resource links</h3><p class="page-sub">Paste a Google Doc or Sheet link next to each name, and share the file as "Anyone with the link: Viewer".</p>
    ${STEPS.flatMap(s => s[2]).map(f => `<label style="display:block;margin-bottom:10px">${f.replace(/_/g, " ")}
      <input type="url" data-key="${f}_TEMPLATE" style="width:100%;padding:8px" placeholder="https://docs.google.com/..."></label>`).join("")}
    <button class="admin-btn-sm" id="mcSave">Save links</button>`;
  const inputs = [...box.querySelectorAll("[data-key]")];
  inputs.forEach(i => i.value = links[i.dataset.key] || "");
  document.getElementById("mcSave").onclick = async () => {
    const next = {};
    for (const i of inputs) {
      const v = i.value.trim();
      if (!v) continue;
      const m = v.match(/^https:\/\/docs\.google\.com\/(document|spreadsheets)\/d\/([\w-]+)/);
      if (!m) { i.focus(); return alert("That isn't a Google Doc or Sheet link."); }
      next[i.dataset.key] = `https://docs.google.com/${m[1]}/d/${m[2]}/copy`;
    }
    try { await setDoc(ref(), next); links = next; alert("Links saved."); }
    catch (e) { console.error(e); alert("Couldn't save the links."); }
  };
}

(function wire() {
  if (typeof window.showTab !== "function") return setTimeout(wire, 150);
  const orig = window.showTab;
  window.showTab = (tab, ...rest) => { orig(tab, ...rest); if (tab === "admin") adminForm(); };
})();

export async function openMinicon() {
  if (!document.getElementById("minicon")) document.getElementById("mainContent")
    .insertAdjacentHTML("beforeend", `<div id="minicon" class="tab-content hidden"></div>`);
  window.showTab("minicon");
  draw();
  try { links = (await getDoc(ref())).data() || {}; draw(); } catch (e) { console.error(e); }
}
