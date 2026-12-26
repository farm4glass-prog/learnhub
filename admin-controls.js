// FARM4GLASS: inactivity penalties, hidden tabs, Profile dropdown fix
import { getApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, getDocs, collection, writeBatch }
  from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

const auth = getAuth(getApp()), db = getFirestore(getApp());
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const isAdmin = () => auth.currentUser?.email === "farm4glass@gmail.com";
const DAY = 86400000;
const TABS = ["courses","speakers","roleplays","practiceExams","planner","analytics","closet","cards",
  "challenge","krillion","games","leaderboard","calendar","blog"];
let hidden = [], cfg = { on: false, days: 7, xp: 25, since: "" }, penalties = new Map(), due = [];

document.head.insertAdjacentHTML("beforeend", `<style>
  /* Profile on top, its links drop down underneath */
  #portal #group-profile{display:flex!important;flex-direction:column!important}
  #portal #group-profile>#nav-profile{order:0!important}
  #portal #group-profile>.nav-sub{order:1!important}
  #portal .f4g-off{display:none!important}
  #f4gAdmin .widget{margin-top:24px}
  #f4gAdmin label{display:inline-block;margin:0 16px 10px 0}
  #f4gAdmin input[type=number]{width:80px;padding:6px}
</style>`);

// Called by script.js so only leaderboard XP drops (not tokens, level or challenge)
window.f4gPenalize = (users, mode) => {
  const out = users.map(u => ({ ...u, xp: Math.max(0, (u.xp || 0) - (penalties.get(u.id) || 0)) }));
  return mode === "xp" || mode === "chapter" ? out.sort((a, b) => b.xp - a.xp) : out;
};

function applyHidden() {
  TABS.forEach(t => {
    const b = $(`#nav-${t}`), off = hidden.includes(t);
    b?.classList.toggle("f4g-off", off && !isAdmin());
    if (b) b.style.opacity = off && isAdmin() ? ".45" : "";
  });
  ["practice", "play", "more"].forEach(g => {
    const el = $(`#group-${g}`);
    el?.classList.toggle("f4g-off", !el.querySelector(".nav-sub-btn:not(.f4g-off)"));
  });
}

async function load() {
  try {
    const [tabs, pen, all] = await Promise.all([getDoc(doc(db, "siteConfig", "tabs")),
      getDoc(doc(db, "siteConfig", "inactivity")), getDocs(collection(db, "xpPenalties"))]);
    hidden = tabs.data()?.hidden || [];
    cfg = { ...cfg, ...pen.data() };
    penalties = new Map(all.docs.map(d => [d.id, d.data().total || 0]));
  } catch (e) { console.error("admin-controls: publish the new Firestore rules", e); }
  applyHidden();
}

function render() {
  if (!isAdmin()) return;
  let box = $("#f4gAdmin");
  if (!box) { box = document.createElement("div"); box.id = "f4gAdmin"; $("#admin").appendChild(box); }
  box.innerHTML = `
    <div class="widget"><h3>Hide tabs from members</h3>
      <p class="page-sub">Checked tabs are hidden. You still see them, faded.</p>
      ${TABS.map(t => `<label><input type="checkbox" data-tab="${t}" ${hidden.includes(t) ? "checked" : ""}>
        ${esc($(`#nav-${t}`)?.textContent.trim() || t)}</label>`).join("")}
      <div><button class="admin-btn-sm" data-do="tabs">Save tabs</button></div>
    </div>
    <div class="widget"><h3>Reduce points</h3>
      <p class="page-sub">Takes XP off a member's leaderboard total.</p>
      <label>Member <select id="mnWho"><option value="">Loading...</option></select></label>
      <label>XP to remove <input type="number" id="mnXp" min="1"></label>
      <label>Reason (only you see it) <input type="text" id="mnWhy" maxlength="200"></label>
      <div><button class="admin-btn-sm" data-do="manual">Reduce points</button>
      <button class="admin-btn-sm ghost" data-do="mundo">Undo their last deduction</button></div>
    </div>
    <div class="widget"><h3>Inactivity penalty</h3>
      <p class="page-sub">Nothing is deducted until you click Apply. Idle days are counted from when you turn this on.</p>
      <label><input type="checkbox" id="inOn" ${cfg.on ? "checked" : ""}> On</label>
      <label>Idle days <input type="number" id="inDays" min="1" value="${cfg.days}"></label>
      <label>XP lost <input type="number" id="inXp" min="1" value="${cfg.xp}"></label>
      <div><button class="admin-btn-sm" data-do="save">Save settings</button>
      <button class="admin-btn-sm ghost" data-do="check">Find inactive members</button></div>
      <div id="inList"></div>
    </div>`;
  members();
}

async function members(selected = "") {
  const users = await getDocs(collection(db, "users"));
  const rows = users.docs.map(d => ({ id: d.id, name: d.data().displayName || "DECA Student",
    email: d.data().email || "", xp: Math.max(0, (d.data().xp || 0) - (penalties.get(d.id) || 0)) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const sel = $("#mnWho");
  if (!sel) return;
  sel.innerHTML = `<option value="">Choose a member</option>` + rows.map(m =>
    `<option value="${m.id}">${esc(m.name)} (${esc(m.email)}), ${m.xp} XP</option>`).join("");
  sel.value = selected;
}

async function manual(undo) {
  const id = $("#mnWho").value;
  if (!id) return alert("Choose a member first.");
  const ref = doc(db, "penaltyRecords", id), penRef = doc(db, "xpPenalties", id);
  const r = (await getDoc(ref)).data() || {};
  const total = (await getDoc(penRef)).data()?.total || 0;
  let next, record;
  if (undo) {
    if (!r.last) return alert("Nothing to undo for this member.");
    next = Math.max(0, total - r.last);
    record = { last: 0 };
  } else {
    const xp = Math.floor(+$("#mnXp").value);
    if (!(xp > 0)) return alert("Enter how much XP to remove.");
    const have = (await getDoc(doc(db, "users", id))).data()?.xp || 0;
    const loss = Math.min(xp, have - total);
    if (loss <= 0) return alert("This member is already at 0 XP.");
    next = total + loss;
    record = { last: loss, reason: $("#mnWhy").value.trim() };
  }
  const batch = writeBatch(db);
  batch.set(penRef, { total: next });
  batch.set(ref, record, { merge: true });
  await batch.commit();
  penalties.set(id, next);
  $("#mnXp").value = $("#mnWhy").value = "";
  await members(id);
  alert(undo ? "Deduction undone." : `Removed ${record.last} XP.`);
}

async function check() {
  const list = $("#inList");
  if (!cfg.on) return (list.textContent = "Turn the penalty on and save first.");
  list.textContent = "Checking...";
  const [users, records] = await Promise.all([getDocs(collection(db, "users")), getDocs(collection(db, "penaltyRecords"))]);
  const rec = new Map(records.docs.map(d => [d.id, d.data()]));
  due = users.docs.map(d => {
    const u = d.data(), r = rec.get(d.id) || {};
    const active = (u.activityLog || []).at(-1)?.at || u.lastActiveDate || "";
    const from = Math.max(...[active, r.chargedAt, cfg.since].map(x => Date.parse(x) || 0));
    const total = penalties.get(d.id) || 0;
    return { id: d.id, name: u.displayName || "DECA Student", r, total,
      idle: Math.floor((Date.now() - from) / DAY), loss: Math.min(cfg.xp, (u.xp || 0) - total) };
  }).filter(m => !m.r.exempt && m.idle >= cfg.days && m.loss > 0);

  // members with a past penalty or an exemption, so either can be reversed
  const past = users.docs.filter(d => rec.get(d.id)?.last || rec.get(d.id)?.exempt).map(d => {
    const r = rec.get(d.id);
    return `<div>${esc(d.data().displayName)}
      ${r.last ? `<button class="admin-btn-sm ghost" data-do="undo" data-id="${d.id}">Undo last ${Number(r.last)} XP</button>` : ""}
      ${r.exempt ? `<button class="admin-btn-sm ghost" data-do="unexempt" data-id="${d.id}">Remove exemption</button>` : ""}</div>`;
  }).join("");

  list.innerHTML = (due.map(m => `<div>${esc(m.name)}: ${m.idle} days idle, lose ${m.loss} XP
      <button class="admin-btn-sm" data-do="apply" data-id="${m.id}">Apply</button>
      <button class="admin-btn-sm ghost" data-do="exempt" data-id="${m.id}">Exempt</button></div>`).join("")
    || "<p>No one is due for a penalty.</p>") + (past ? `<h4>Past penalties and exemptions</h4>${past}` : "");
}

async function act(what, id) {
  if (what === "tabs") {
    hidden = [...document.querySelectorAll("#f4gAdmin [data-tab]:checked")].map(i => i.dataset.tab);
    await setDoc(doc(db, "siteConfig", "tabs"), { hidden });
    applyHidden();
    return alert("Tabs saved.");
  }
  if (what === "save") {
    const on = $("#inOn").checked;
    cfg = { on, days: Math.max(1, +$("#inDays").value || 7), xp: Math.max(1, +$("#inXp").value || 25),
      since: on ? (cfg.on && cfg.since) || new Date().toISOString() : "" };
    await setDoc(doc(db, "siteConfig", "inactivity"), cfg);
    return alert("Settings saved.");
  }
  if (what === "check") return check();
  if (what === "manual" || what === "mundo") return manual(what === "mundo");

  const ref = doc(db, "penaltyRecords", id);
  if (what === "exempt" || what === "unexempt") {
    await setDoc(ref, { exempt: what === "exempt" }, { merge: true });
  } else {
    const r = (await getDoc(ref)).data() || {};
    const total = (await getDoc(doc(db, "xpPenalties", id))).data()?.total || 0;
    const m = due.find(x => x.id === id);
    if (what === "apply" && !m) return;
    if (what === "undo" && !r.last) return;
    const next = what === "apply" ? total + m.loss : Math.max(0, total - r.last);
    const batch = writeBatch(db);
    batch.set(doc(db, "xpPenalties", id), { total: next });
    batch.set(ref, what === "apply" ? { last: m.loss, chargedAt: new Date().toISOString() } : { last: 0 }, { merge: true });
    await batch.commit();
    penalties.set(id, next);
  }
  return check();
}

document.addEventListener("click", async e => {
  const b = e.target.closest?.("#f4gAdmin [data-do]");
  if (!b) return;
  b.disabled = true;
  try { await act(b.dataset.do, b.dataset.id); }
  catch (err) { console.error(err); alert("Couldn't save. Check the Firestore rules and console."); }
  b.disabled = false;
});

(function wire() {
  if (typeof window.showTab !== "function") return setTimeout(wire, 150);
  const orig = window.showTab;
  window.showTab = (tab, ...rest) => {
    if (hidden.includes(tab) && !isAdmin()) return;
    orig(tab, ...rest);
    if (tab === "admin") render();
  };
})();

onAuthStateChanged(auth, user => { if (user) load(); else $("#f4gAdmin")?.remove(); });

import "./membership.js";
