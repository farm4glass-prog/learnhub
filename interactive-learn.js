// Farm4Glass: Interactive tab (pilot: Business Law). Load AFTER script.js.
import { getApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

// a = correct answer. wrong = [answer, why it's wrong]
const UNITS = {
  "business-law": [
    { id: "contract", name: "Contracts",
      explain: "A contract is an agreement the law will enforce. It generally needs an offer, acceptance, consideration (each side gives something of value), capacity (able to agree) and a legal purpose.",
      simple: "Both sides agree to a trade, both are allowed to agree, and the trade is legal.",
      example: "A bakery offers to make 100 cupcakes for $200 and a school club accepts.",
      vs: ["a promise to give a gift", "A gift promise is one-sided. Without something given in return, it usually isn't enforceable."],
      q: "A friend promises to give you a bike for free, then changes their mind. What is most clearly missing?",
      a: "Consideration", wrong: [["Acceptance", "You can accept a gift. The problem is that you gave nothing back."], ["Legal purpose", "Giving a bike is legal. Look at what each side gives."]] },
    { id: "ownership", name: "Forms of ownership",
      explain: "A sole proprietorship has one owner. A partnership has two or more. A corporation is a separate legal entity owned by shareholders. An LLC mixes limited liability with flexible management.",
      simple: "The main questions are: how many owners, and is the business legally separate from them?",
      example: "Someone mowing lawns alone without registering an entity is usually a sole proprietor.",
      vs: ["partnership vs. corporation", "General partners can be personally responsible for business debts. Shareholders usually risk only what they invested."],
      q: "Which form is owned by shareholders?",
      a: "Corporation", wrong: [["General partnership", "Its owners are called partners, not shareholders."], ["Sole proprietorship", "It has a single owner and issues no shares."]] },
    { id: "liability", name: "Liability",
      explain: "Unlimited liability means an owner's personal property can be used to pay business debts. Limited liability generally means owners lose no more than what they invested.",
      simple: "Unlimited: your own savings are at risk. Limited: usually only the money you put in.",
      example: "If a sole proprietor's shop can't pay a loan, the lender may go after the owner's personal savings.",
      vs: ["limited liability", "Limited liability protects owners' personal assets. It does not erase the business's own debt."],
      q: "Which owner typically has unlimited liability?",
      a: "Sole proprietor", wrong: [["Corporate shareholder", "Shareholders usually risk only their investment."], ["LLC member", "The LL in LLC stands for limited liability."]] },
    { id: "civil", name: "Civil vs. criminal law",
      explain: "Criminal law covers offenses against society, prosecuted by the government. Civil law covers disputes between parties, where the usual remedy is money or a court order.",
      simple: "Criminal: the government charges you. Civil: someone sues you.",
      example: "A supplier suing a store over an unpaid invoice is a civil case.",
      vs: ["burden of proof", "In the U.S., criminal cases require proof beyond a reasonable doubt. Most civil cases use the lower preponderance of the evidence standard."],
      q: "A customer sues a company for breaking a contract. What kind of case is this?",
      a: "Civil", wrong: [["Criminal", "A private party is suing, not the government prosecuting."], ["Administrative", "That involves government agencies and their rules, not a private contract suit."]] },
    { id: "tort", name: "Torts and negligence",
      explain: "A tort is a civil wrong, other than a breach of contract, that harms someone. Negligence is a tort caused by failing to use reasonable care.",
      simple: "Someone got hurt because another party wasn't careful enough.",
      example: "A store leaves a spill unmarked for hours and a shopper slips.",
      vs: ["intentional torts", "Negligence is carelessness. An intentional tort, such as defamation or trespass, involves a deliberate act."],
      q: "A restaurant ignores a broken chair and a guest falls. This is best described as:",
      a: "Negligence", wrong: [["Breach of contract", "The harm comes from careless conduct, not a broken agreement."], ["Fraud", "Fraud requires intentional deception."]] },
    { id: "ip", name: "Intellectual property",
      explain: "Trademarks protect brand identifiers. Copyrights protect original creative works. Patents protect inventions. Trade secrets protect valuable confidential information.",
      simple: "Brand = trademark. Creative work = copyright. Invention = patent. Secret = trade secret.",
      example: "A company's logo is a trademark, and its new machine design may be patented.",
      vs: ["copyright vs. trademark", "Copyright protects the creative work itself. Trademark protects what tells customers who a product comes from."],
      q: "What mainly protects a brand name customers recognize?",
      a: "Trademark", wrong: [["Patent", "Patents are for inventions."], ["Copyright", "Short names generally aren't covered by copyright."]] }
  ]
};

const DAY = 86400000;
const db = getFirestore(getApp());
const auth = getAuth(getApp());
let key, list, data, mode, i, queue, open = false;

const $ = s => document.querySelector(s);
const ref = () => doc(db, "users", auth.currentUser.uid, "activities", "learn-" + key);
const local = () => `f4g-learn-${auth.currentUser.uid}-${key}`;
const rec = c => data[c.id] || { box: 0, due: 0 };
const level = c => !rec(c).box ? "New" : rec(c).box === 1 ? "Shaky" : rec(c).box === 2 ? "Learning" : "Solid";

async function load() {
  data = {};
  try { data = JSON.parse(localStorage.getItem(local())) || {}; } catch {}
  try { const s = await getDoc(ref()); if (s.exists()) data = s.data().concepts || data; }
  catch (e) { console.error("Couldn't load learning progress", e); }
}

// Right answers push the next review further out; a miss brings it straight back.
function grade(c, ok) {
  const box = ok ? Math.min(4, Math.max(2, rec(c).box + 1)) : 1;
  data[c.id] = { box, due: Date.now() + [0, 0, 1, 3, 7][box] * DAY };
  try { localStorage.setItem(local(), JSON.stringify(data)); } catch {}
  setDoc(ref(), { concepts: data, updatedAt: new Date().toISOString() })
    .catch(e => console.error("Couldn't save learning progress", e));
}

function view(html) {
  const pane = $("#unitPane");
  if (!pane || !open) return;
  const solid = list.filter(c => level(c) === "Solid").length;
  pane.innerHTML = `<div class="il"><div class="il-modes">
    ${["learn", "review", "progress"].map(m => `<button data-mode="${m}" class="${m === mode ? "on" : ""}">${m[0].toUpperCase() + m.slice(1)}</button>`).join("")}
    <span>${solid} of ${list.length} solid</span></div><div class="il-card">${html}</div></div>`;
  pane.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => start(b.dataset.mode));
}
const on = (s, fn) => { const el = $(s); if (el) el.onclick = fn; };

function start(m, only) {
  mode = m; i = 0;
  if (m === "learn") return teach();
  if (m === "progress") return progress();
  queue = only || list.filter(c => rec(c).due <= Date.now());
  card();
}

function teach() {
  const c = list[i];
  view(`<small>Topic ${i + 1} of ${list.length}</small><h2>${c.name}</h2><p>${c.explain}</p>
    <div class="il-help"><button id="ilS">Explain it simpler</button><button id="ilE">Give me an example</button><button id="ilV">Compare: ${c.vs[0]}</button></div>
    <div id="ilX" aria-live="polite"></div><button class="il-go" id="ilC">Check my understanding</button>`);
  const show = t => { const x = $("#ilX"); x.textContent = t; x.className = "il-note"; };
  on("#ilS", () => show(c.simple)); on("#ilE", () => show(c.example)); on("#ilV", () => show(c.vs[1]));
  on("#ilC", () => check(c, true));
}

function check(c, first) {
  const opts = [[c.a, null], ...c.wrong].sort(() => Math.random() - 0.5);
  view(`<h3>${c.q}</h3>${opts.map((o, n) => `<button class="il-opt" data-n="${n}">${o[0]}</button>`).join("")}<div id="ilX" aria-live="polite"></div>`);
  document.querySelectorAll(".il-opt").forEach(b => b.onclick = () => {
    const why = opts[b.dataset.n][1];
    document.querySelectorAll(".il-opt").forEach(x => x.disabled = true);
    b.classList.add(why ? "no" : "yes");
    // Only the first try counts toward mastery, so retries can't inflate it.
    if (first) grade(c, !why);
    const x = $("#ilX"); x.className = "il-note";
    x.innerHTML = why ? `<p>${why}</p><p><b>Another way to see it:</b> ${c.simple} ${c.example}</p><button class="il-go" id="ilN">Try again</button>`
      : `<p>Correct.</p><button class="il-go" id="ilN">${i + 1 < list.length ? "Next topic" : "See my progress"}</button>`;
    on("#ilN", () => {
      if (why) return check(c, false);
      if (++i < list.length) teach(); else start("progress");
    });
  });
}

function card() {
  const c = queue[i];
  if (!c) {
    view(`<h3>You're caught up.</h3><p>Nothing is due right now.</p><button class="il-go" id="ilA">Practice all cards</button>`);
    return on("#ilA", () => start("review", [...list]));
  }
  view(`<small>Card ${i + 1} of ${queue.length}</small><h3>${c.q}</h3><p>Say your answer before you look.</p>
    <div id="ilX" aria-live="polite"></div><button class="il-go" id="ilF">Show answer</button>`);
  on("#ilF", () => {
    $("#ilF").remove();
    const x = $("#ilX"); x.className = "il-note";
    x.innerHTML = `<p><b>${c.a}.</b> ${c.simple}</p><button class="il-go" id="ilY">I knew it</button> <button class="il-go alt" id="ilM">I missed it</button>`;
    const next = ok => { grade(c, ok); if (!ok) queue.push(c); i++; card(); };
    on("#ilY", () => next(true)); on("#ilM", () => next(false));
  });
}

function progress() {
  const weak = list.filter(c => ["Shaky", "Learning"].includes(level(c)));
  view(`<h3>Your progress</h3>${list.map(c => `<div class="il-row"><span>${c.name}</span><em class="${level(c)}">${level(c)}</em></div>`).join("")}
    ${weak.length ? `<button class="il-go" id="ilW">Review my weak spots</button>` : ""}`);
  on("#ilW", () => start("review", weak));
}

// Add the tab whenever script.js draws a cluster unit we have content for.
function addTab() {
  const bar = $("#unitTabs"), title = $(".unit-view-head h1");
  if (!bar || !title || !auth.currentUser || bar.querySelector(".il-tab")) return;
  const slug = title.textContent.replace(/^Unit\s*\d+\s*:?\s*/i, "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
  if (!UNITS[slug] || !bar.textContent.includes("Practice questions")) return;
  if (key !== slug || !$("#unitPane .il")) open = false;
  const btn = document.createElement("button");
  btn.className = "unit-tab il-tab" + (open ? " active" : "");
  btn.innerHTML = "<span>Interactive</span>";
  btn.onclick = async () => {
    // Switching to the empty activity pane stops the video/article timer.
    window.switchUnitTab("activity");
    open = true; key = slug; list = UNITS[slug];
    bar.querySelectorAll(".unit-tab").forEach(t => t.classList.toggle("active", t.classList.contains("il-tab")));
    $("#unitPane").innerHTML = `<div class="il">Loading your progress...</div>`;
    await load();
    start("learn");
  };
  bar.appendChild(btn);
}
new MutationObserver(addTab).observe($("#lessonViewContent"), { childList: true, subtree: true });

document.head.insertAdjacentHTML("beforeend", `<style>
.il{max-width:760px}
.il-modes{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px}
.il-modes span{margin-left:auto;font-size:13px;font-weight:700;color:#4a6c8c}
.il button{font:700 14px Montserrat,sans-serif;cursor:pointer;border-radius:999px;border:1.5px solid #b9d3e8;background:#fff;color:#0f5f8c;padding:9px 16px}
.il button.on,.il button.il-go{background:#0f5f8c;border-color:#0f5f8c;color:#fff}
.il button.alt{background:#fff;color:#0f5f8c}
.il-card{background:#fff;border-radius:22px;padding:26px;border:1px solid #dbe8f4}
.il-card h2,.il-card h3{margin:6px 0 12px;color:#0a1a2b;line-height:1.35}
.il-card p{line-height:1.65;margin-bottom:12px}
.il-card small{color:#4a6c8c;font-weight:700}
.il-help{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}
.il-note{background:#eef7fd;border-radius:14px;padding:16px;margin:0 0 16px;line-height:1.6}
.il button.il-opt{display:block;width:100%;text-align:left;border-radius:14px;margin-bottom:10px;padding:14px 16px}
.il button.il-opt.yes{background:#dcfce7;border-color:#059669}
.il button.il-opt.no{background:#fee2e2;border-color:#dc2626}
.il-row{display:flex;justify-content:space-between;padding:12px 0;border-bottom:1px solid #e2e8f0;font-weight:600}
.il-row em{font-style:normal;color:#4a6c8c}.il-row em.Solid{color:#047857}.il-row em.Shaky{color:#b45309}
@media(max-width:768px){.il-card{padding:18px}.il-go{margin-top:6px;width:100%}}
</style>`);
