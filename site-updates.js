/* =========================================================================
   FARM4GLASS — SITE UPDATES
   Loads after script.js (type="module") and reuses its Firebase app, so
   script.js needs no change.

   1. Farm Challenge announcement popup on the landing page
   2. "Sign Up" buttons for the free written-event help section
   3. Dashboard card + "Submit Written for Review" form (students)
      -> students paste a Google Drive link (no Firebase Storage needed)
   4. Submissions inbox (admin only)

   Needs: the Firestore rules for collection "writtenReviews".
   ========================================================================= */

import { getApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-auth.js";
import {
  getFirestore, doc, setDoc, updateDoc, collection, getDocs, query, orderBy, limit
} from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

const app = getApp();
const auth = getAuth(app);
const db = getFirestore(app);

const ADMIN_EMAILS = ["farm4glass@gmail.com"];

const WRITTEN_EVENTS = {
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

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const isAdminUser = u => !!u && ADMIN_EMAILS.includes(u.email);
const $ = id => document.getElementById(id);
const isDriveLink = s => /^https:\/\/(drive|docs)\.google\.com\/\S+$/.test(s) && s.length <= 2000;

/* ------------------------------------------------------------------------
   1 + 2. LANDING PAGE
   ------------------------------------------------------------------------ */

const POPUP_KEY = "f4g-challenge-popup-seen";

function closeChallengePopup() {
  $("challengePopup")?.classList.add("hidden");
  try { sessionStorage.setItem(POPUP_KEY, "1"); } catch (e) { /* storage off */ }
}

function initLanding() {
  const popup = $("challengePopup");

  // Anything with data-signup opens Google sign-in, same as the nav button.
  document.querySelectorAll("[data-signup]").forEach(btn => {
    btn.addEventListener("click", () => {
      closeChallengePopup();
      $("landingLogin")?.click();
    });
  });

  if (!popup) return;

  popup.querySelectorAll("[data-popup-close]").forEach(el => el.addEventListener("click", closeChallengePopup));
  popup.addEventListener("click", e => { if (e.target === popup) closeChallengePopup(); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !popup.classList.contains("hidden")) closeChallengePopup();
  });

  let seen = false;
  try { seen = sessionStorage.getItem(POPUP_KEY) === "1"; } catch (e) { /* ignore */ }
  if (seen) return;

  setTimeout(() => {
    const landingVisible = !$("landingPage")?.classList.contains("hidden");
    if (!landingVisible) return;
    popup.classList.remove("hidden");
    popup.querySelector(".cp-close")?.focus();
  }, 1400);
}

/* ------------------------------------------------------------------------
   3. WRITTEN REVIEW — student side
   ------------------------------------------------------------------------ */

function eventOptionsHtml() {
  return `<option value="">Select your event...</option>` + Object.entries(WRITTEN_EVENTS).map(([group, items]) =>
    `<optgroup label="${esc(group)}">${items.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join("")}</optgroup>`
  ).join("");
}

function buildModal() {
  if ($("wrOverlay")) return;
  const el = document.createElement("div");
  el.id = "wrOverlay";
  el.className = "wr-overlay hidden";
  el.innerHTML = `
    <div class="wr-modal" role="dialog" aria-modal="true" aria-labelledby="wrTitle">
      <button class="wr-x" type="button" data-wr-close aria-label="Close">&times;</button>

      <div id="wrFormView">
        <h2 id="wrTitle">Submit your written for review</h2>
        <p class="wr-sub">Free feedback from an ICDC finalist (Innovation Plan) who also placed 2nd at states.</p>

        <div class="wr-guidelines">
          <div class="wr-guidelines-title">Guidelines</div>
          <ul>
            <li>Submit at least <strong>3 days before</strong> your competition submission deadline, so there's time to make changes.</li>
            <li>You'll receive your feedback by <strong>email</strong>.</li>
            <li>Please give us <strong>viewing access</strong> to your file: in Google Drive, click Share and set it to <strong>"Anyone with the link can view"</strong>, or share it with <strong>farm4glass@gmail.com</strong>.</li>
          </ul>
        </div>

        <form id="wrForm" novalidate>
          <div class="wr-grid">
            <div class="wr-field">
              <label for="wrName">Name</label>
              <input type="text" id="wrName" maxlength="80" autocomplete="name" required>
            </div>
            <div class="wr-field">
              <label for="wrEmail">Email</label>
              <input type="email" id="wrEmail" maxlength="120" autocomplete="email" required>
            </div>
            <div class="wr-field">
              <label for="wrAssociation">Association</label>
              <input type="text" id="wrAssociation" list="associationList" maxlength="80" placeholder="e.g., California DECA" required>
            </div>
            <div class="wr-field">
              <label for="wrEvent">Event Name</label>
              <select id="wrEvent" required>${eventOptionsHtml()}</select>
            </div>
          </div>

          <div class="wr-field">
            <label for="wrLink">Google Drive Link</label>
            <input type="url" id="wrLink" maxlength="1000" placeholder="https://drive.google.com/..." required>
            <p class="wr-sub" style="margin:6px 0 0;font-size:.85em;">Please give us viewing access (set to "Anyone with the link can view", or share with farm4glass@gmail.com), or we won't be able to open your file.</p>
          </div>

          <div class="wr-field">
            <label for="wrComments">Comments <span class="wr-optional">optional</span></label>
            <textarea id="wrComments" rows="4" maxlength="1000" placeholder="Anything you want the reviewer to focus on?"></textarea>
          </div>

          <div class="wr-error hidden" id="wrError"></div>

          <button type="submit" class="btn-primary wr-submit" id="wrSubmit">Submit for Review</button>
        </form>
      </div>

      <div id="wrDoneView" class="wr-done hidden">
        <h2>Submitted</h2>
        <p class="wr-sub">Thanks! Your written is in. Check your email for feedback.</p>
        <button type="button" class="btn-primary" data-wr-close>Done</button>
      </div>
    </div>`;
  document.body.appendChild(el);

  el.addEventListener("click", e => { if (e.target === el) closeModal(); });
  el.querySelectorAll("[data-wr-close]").forEach(b => b.addEventListener("click", closeModal));
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !el.classList.contains("hidden")) closeModal(); });

  $("wrForm").addEventListener("submit", submitWritten);
}

function showError(msg) {
  const box = $("wrError");
  box.textContent = msg;
  box.classList.toggle("hidden", !msg);
}

function openModal() {
  buildModal();
  const user = auth.currentUser;
  $("wrFormView").classList.remove("hidden");
  $("wrDoneView").classList.add("hidden");
  showError("");
  if (user) {
    if (!$("wrName").value) $("wrName").value = user.displayName || "";
    if (!$("wrEmail").value) $("wrEmail").value = user.email || "";
  }
  $("wrOverlay").classList.remove("hidden");
  document.body.classList.add("f4g-locked");
}

function closeModal() {
  $("wrOverlay")?.classList.add("hidden");
  document.body.classList.remove("f4g-locked");
}

async function submitWritten(e) {
  e.preventDefault();
  const user = auth.currentUser;
  if (!user) return showError("Please sign in first.");

  const name = $("wrName").value.trim();
  const email = $("wrEmail").value.trim();
  const association = $("wrAssociation").value.trim();
  const eventName = $("wrEvent").value;
  const comments = $("wrComments").value.trim();
  const fileUrl = $("wrLink").value.trim();

  if (!name || !email || !association || !eventName) return showError("Please fill in your name, email, association, and event.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return showError("That email doesn't look right.");
  if (/[<>]/.test(name + association + comments)) return showError("Please remove < and > characters.");
  if (!fileUrl) return showError("Please paste the Google Drive link to your written.");
  if (!isDriveLink(fileUrl)) return showError("That doesn't look like a Google Drive or Google Docs link. It should start with https://drive.google.com/ or https://docs.google.com/");

  const btn = $("wrSubmit");
  btn.disabled = true;
  btn.textContent = "Submitting...";
  showError("");

  const id = `wr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  try {
    await setDoc(doc(db, "writtenReviews", id), {
      id, uid: user.uid,
      name, email, association, eventName, comments,
      fileUrl,
      status: "new",
      submittedAt: new Date().toISOString()
    });

    $("wrForm").reset();
    $("wrFormView").classList.add("hidden");
    $("wrDoneView").classList.remove("hidden");
  } catch (err) {
    console.error("Written review submit failed:", err);
    showError(`Couldn't submit that (${err.code || "error"}). Check your connection and try again. If it keeps happening, email farm4glass@gmail.com.`);
  } finally {
    btn.disabled = false;
    btn.textContent = "Submit for Review";
  }
}

/* ------------------------------------------------------------------------
   4. SUBMISSIONS INBOX — admin only
   ------------------------------------------------------------------------ */

async function openInbox() {
  let box = $("wrInbox");
  if (!box) {
    box = document.createElement("div");
    box.id = "wrInbox";
    box.className = "wr-overlay hidden";
    box.innerHTML = `<div class="wr-modal wr-modal-wide"><button class="wr-x" type="button" id="wrInboxClose" aria-label="Close">&times;</button><h2>Written submissions</h2><div id="wrInboxBody"></div></div>`;
    document.body.appendChild(box);
    const close = () => { box.classList.add("hidden"); document.body.classList.remove("f4g-locked"); };
    box.addEventListener("click", e => { if (e.target === box) close(); });
    $("wrInboxClose").addEventListener("click", close);
  }
  box.classList.remove("hidden");
  document.body.classList.add("f4g-locked");
  const body = $("wrInboxBody");
  body.innerHTML = `<p class="wr-sub">Loading...</p>`;

  try {
    const snap = await getDocs(query(collection(db, "writtenReviews"), orderBy("submittedAt", "desc"), limit(100)));
    const rows = snap.docs.map(d => d.data());
    if (!rows.length) { body.innerHTML = `<p class="wr-sub">No submissions yet.</p>`; return; }

    body.innerHTML = rows.map(r => {
      const subject = encodeURIComponent(`Feedback on your ${r.eventName} written`);
      const linkOk = typeof r.fileUrl === "string" && /^https:\/\//.test(r.fileUrl);
      return `
        <div class="wr-row ${r.status === "reviewed" ? "done" : ""}">
          <div class="wr-row-main">
            <div class="wr-row-title">${esc(r.name)} <span>· ${esc(r.eventName)}</span></div>
            <div class="wr-row-meta">${esc(r.association)} · ${esc(r.email)} · ${esc(new Date(r.submittedAt).toLocaleString())}</div>
            ${r.comments ? `<div class="wr-row-comments">${esc(r.comments)}</div>` : ""}
          </div>
          <div class="wr-row-actions">
            ${linkOk ? `<a class="admin-btn-sm" href="${esc(r.fileUrl)}" target="_blank" rel="noopener">Open link</a>` : ""}
            <a class="admin-btn-sm ghost" href="mailto:${esc(r.email)}?subject=${subject}">Email feedback</a>
            ${r.status === "reviewed"
              ? `<span class="wr-badge">Reviewed</span>`
              : `<button class="admin-btn-sm ghost" data-reviewed="${esc(r.id)}">Mark reviewed</button>`}
          </div>
        </div>`;
    }).join("");

    body.querySelectorAll("[data-reviewed]").forEach(b => b.addEventListener("click", async () => {
      try {
        await updateDoc(doc(db, "writtenReviews", b.dataset.reviewed), { status: "reviewed" });
        openInbox();
      } catch (err) { console.error(err); alert("Couldn't update that — check the console."); }
    }));
  } catch (err) {
    console.error("Couldn't load submissions:", err);
    body.innerHTML = `<p class="wr-sub">Couldn't load submissions. Publish the Firestore rule for "writtenReviews" and check the console.</p>`;
  }
}

/* ------------------------------------------------------------------------
   DASHBOARD CARD
   ------------------------------------------------------------------------ */

function renderDashboardCard(user) {
  const slot = $("writtenReviewCard");
  if (!slot) return;
  slot.innerHTML = `
    <div class="wr-card">
      <div class="wr-card-text">
        <div class="wr-card-title">Free written event review</div>
        <div class="wr-card-sub">Get feedback from an ICDC finalist. Submit at least 3 days before your deadline and we'll email you your feedback.</div>
      </div>
      <div class="wr-card-btns">
        <button type="button" class="btn-primary" id="wrOpenBtn">Submit Written for Review</button>
        ${isAdminUser(user) ? `<button type="button" class="admin-btn-sm ghost" id="wrInboxBtn">View submissions</button>` : ""}
      </div>
    </div>`;
  $("wrOpenBtn").addEventListener("click", openModal);
  $("wrInboxBtn")?.addEventListener("click", openInbox);
}

onAuthStateChanged(auth, user => {
  if (user) renderDashboardCard(user);
  else { const slot = $("writtenReviewCard"); if (slot) slot.innerHTML = ""; closeModal(); }
});

initLanding();
