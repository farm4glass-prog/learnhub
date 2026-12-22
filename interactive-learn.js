// Farm4Glass: Interactive learning path. Load AFTER script.js.
import { getApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

// To add content: one line per card ->  Term|what it means|example
// A line starting with # begins a new step on the path.
const UNITS = {
"business-law": `
#Who owns the business?
Sole proprietorship|One person owns and runs it, keeps the profits and carries the risk|A solo lawn-mowing business
General partnership|Two or more owners share control and can owe the business's debts|Two friends run a cookie company
Limited partner|An investor whose loss is capped at what they put in|Funding a makeup startup without running it
Corporation|A state-chartered entity, legally separate from the shareholders who own it|A public company selling stock
Unlimited liability|Personal property can be taken to pay business debts|A lender goes after the owner's savings
#Settling disputes
Litigation|Settling a dispute in court, usually slow and costly|A lawsuit that goes to trial
Arbitration|A neutral third party hears both sides and decides the winner|A contract sends disputes to a private decider
Mediation|A neutral third party helps both sides agree on a compromise|A facilitator helps two partners settle
Plaintiff|The one who brings a lawsuit|A customer files a complaint
Discovery|The pretrial stage where each side gets information from the other|Requesting emails before trial
#Regulators and torts
FTC|Protects consumers and fair competition|Challenging a merger that would create a monopoly
OSHA|Sets and enforces workplace safety standards|Inspecting a warehouse
SEC|Regulates the buying and selling of securities|Investigating insider trading
Defamation|Harming someone's reputation with a false statement|Posting a made-up accusation
Conversion|Wrongfully taking or using another's personal property|Giving away a coworker's laptop`,
"channel-management": `
#How products travel
Channel of distribution|The path a product takes from producer to final user|Maker to wholesaler to retailer to you
Intermediary|A business that helps move products between maker and buyer|A wholesaler
Intensive distribution|Selling in as many outlets as possible|Gum
Selective distribution|Selling through a limited set of chosen outlets|A clothing brand in certain stores
Exclusive distribution|Selling through one or very few outlets in an area|A luxury car dealer
#Conflicts and markets
Vertical conflict|A clash between different levels of one channel|Manufacturer vs. wholesaler
Horizontal conflict|A clash between members at the same level|Two retailers
Gray market|Legal but unauthorized resale outside the intended channel|Reselling genuine goods unofficially
Black market|Illegal trade in goods|Selling stolen items
WMS|Software that tracks stock as it is received, picked and shipped|Scanning boxes in a warehouse`,
"marketing-information-management": `
#Research basics
Primary research|New data the business collects itself|Running its own survey
Secondary research|Using data that already exists|Reading a census report
Quantitative research|Measures how many or how much|Counting purchases
Qualitative research|Explores why and how through words|A focus group discussion
Exploratory research|A first look when little is known about a problem|Informal chats before a study
#Sampling
Stratified sampling|Split the population into groups, then sample randomly from each|Some students from every grade
Systematic sampling|Pick every nth name from a list|Every 10th customer on file
Cluster sampling|Divide by area, then randomly sample within areas|Picking certain neighborhoods
Convenience sampling|Ask whoever is easiest to reach|Polling people in your class
Snowball sampling|Participants recruit more participants|A respondent refers a friend`,
"product-service-management": `
#Product life cycle and mix
Introduction stage|A new product launches with heavy promotion|A debut campaign
Maturity stage|Sales peak and the focus shifts to holding position|A long-established soda
Decline stage|Sales fall and spending gets cut|DVD players
Product width|How many product lines a company carries|Snacks, drinks and cereal
Product depth|The variety of options within a line|One chip in many flavors
#Brands and warranties
Private brand|A brand owned by a retailer or other middleman|A store's own cereal
Brand recognition|Shoppers can identify the brand|Knowing a logo on sight
Brand preference|Shoppers choose it when available but will accept another|Usually picking one soda
Brand insistence|Shoppers refuse any substitute|Driving across town for one brand
Implied warranty|An unstated promise that the product works as expected|A new toaster should toast`,
"promotion": `
#The promotional mix
Advertising|Paid, nonpersonal messages through media|A TV commercial
Personal selling|Direct conversation between a seller and a buyer|A home tour with an agent
Sales promotion|A short-term incentive to buy|Buy one, get one free
Public relations|Building goodwill between a business and the public|A press conference
Direct marketing|Messages sent straight to specific people|An emailed coupon
#Strategy and ads
Push policy|Promotion aimed at channel members|Incentives for retailers
Pull policy|Promotion aimed at consumers so they ask for the product|Ads that send shoppers to stores
Institutional promotion|Building the company's image instead of selling one item|Highlighting community service
White space|The empty area in an ad|Margins around a photo
Call to action|The line telling the audience what to do next|"Sign up today"`,
"selling": `
#The selling process
Preapproach|Learning about the product and customer before the sale|Studying features the night before
Approach|The first moments, used to put the customer at ease|A friendly greeting
Determining needs|Asking and listening to find what the customer wants|"What will you use it for?"
Handling objections|Addressing the customer's doubts|Explaining why the price is fair
Suggestion selling|Offering an extra item that fits the purchase|Socks with shoes
#Features and benefits
Feature|A physical characteristic of a product|A waterproof zipper
Benefit|The advantage the customer gets|Your laptop stays dry
Obvious benefit|An advantage that needs little explanation|A bigger screen is easier to see
Hidden benefit|An advantage a salesperson has to point out|Stitching that lasts years
Exclusive benefit|An advantage no competitor offers|A patented cushion`,
"emotional-intelligence": `
#The four areas
Self-awareness|Recognizing your emotions and how they affect your actions|Noticing you're getting defensive
Self-management|Controlling your emotions and adapting|Pausing before replying
Social awareness|Reading and understanding how others feel|Sensing a teammate is stressed
Relationship management|Using that understanding to build trust and work together|Resolving a team conflict
Empathy|Understanding a feeling from the other person's point of view|Imagining a customer's frustration
#Motivation and teams
Intrinsic motivation|Drive that comes from within|Studying because you enjoy it
Extrinsic motivation|Drive from outside rewards or pressure|Working for a bonus
Quality circle|A group that meets to solve work problems and improve|Staff fixing a slow checkout
Primary diversity dimension|A trait you generally can't change|Age
Secondary diversity dimension|A trait that can change over life|Education level`
};

const DAY = 86400000;
const db = getFirestore(getApp()), auth = getAuth(getApp());
const $ = s => document.querySelector(s);
const mix = a => [...a].sort(() => Math.random() - .5);
let key, steps, data, open = false;

const parse = text => text.trim().split("\n").reduce((out, line) => {
  if (line[0] === "#") out.push({ title: line.slice(1), cards: [] });
  else { const [term, def, ex] = line.split("|"); out[out.length - 1].cards.push({ term, def, ex }); }
  return out;
}, []);

const ref = () => doc(db, "users", auth.currentUser.uid, "activities", "learn-" + key);
const local = () => `f4g-path-${auth.currentUser.uid}-${key}`;

async function load() {
  data = null;
  try { const s = await getDoc(ref()); data = s.exists() ? s.data().path : null; }
  catch (e) { console.error("Couldn't load path progress", e); }
  try { data = data || JSON.parse(localStorage.getItem(local())); } catch {}
  data = data || { stars: {}, cards: {} };
}

function save() {
  try { localStorage.setItem(local(), JSON.stringify(data)); } catch {}
  setDoc(ref(), { path: data, updatedAt: new Date().toISOString() })
    .catch(e => console.error("Couldn't save path progress", e));
}

// Misses come back right away; correct answers wait 1, 3, then 7 days.
function grade(c, ok) {
  const box = ok ? Math.min(3, (data.cards[c.term]?.box || 0) + 1) : 0;
  data.cards[c.term] = { box, due: Date.now() + [0, 1, 3, 7][box] * DAY };
  save();
}

function view(html) {
  const pane = $("#unitPane");
  if (pane && open) pane.innerHTML = `<div class="il">${html}</div>`;
  return pane && open;
}

function path() {
  const all = steps.flatMap(s => s.cards);
  const due = all.filter(c => data.cards[c.term] && data.cards[c.term].due <= Date.now());
  const done = steps.filter((s, i) => data.stars[i]).length;
  const nodes = [...steps, { title: "Barn boss: mix of everything", cards: all, boss: true }];
  if (!view(`<div class="il-top"><b>${done} of ${steps.length} steps cleared</b>
    ${due.length ? `<button id="ilDue">Review ${due.length} due</button>` : ""}</div>
    <ol class="il-path">${nodes.map((s, i) => {
      const stars = data.stars[s.boss ? "boss" : i];
      const locked = s.boss ? done < steps.length : i > 0 && !data.stars[i - 1];
      return `<li style="margin-left:${[0, 36, 72, 36][i % 4]}px">
        <button class="il-node ${stars ? "done" : locked ? "locked" : "now"}" data-i="${i}" ${locked ? "disabled" : ""}>
        <span>${stars ? "✓" : i + 1}</span><div><b>${s.title}</b>
        <small>${stars ? "★".repeat(stars) + "☆".repeat(3 - stars) : locked ? "Locked" : "Start here"} · ${s.boss ? 10 : s.cards.length} cards</small></div></button></li>`;
    }).join("")}</ol>`)) return;
  document.querySelectorAll(".il-node").forEach(b => b.onclick = () => {
    const i = +b.dataset.i, s = nodes[i];
    s.boss ? quiz(mix(all).slice(0, 10), all, "boss") : learn(s, i, 0);
  });
  if (due.length) $("#ilDue").onclick = () => quiz(mix(due), all, null);
}

function learn(step, s, n) {
  const c = step.cards[n];
  view(`<button id="ilBack">Back to path</button><div class="il-card"><small>Card ${n + 1} of ${step.cards.length}</small>
    <h2>${c.term}</h2><p id="ilDef" hidden>${c.def}.</p><p id="ilEx" class="il-note" hidden>${c.ex}</p>
    <button class="il-go" id="ilNext">Flip card</button> <button id="ilShow" hidden>Give me an example</button></div>`);
  $("#ilBack").onclick = path;
  $("#ilShow").onclick = () => $("#ilEx").hidden = false;
  $("#ilNext").onclick = () => {
    if ($("#ilDef").hidden) {
      $("#ilDef").hidden = $("#ilShow").hidden = false;
      $("#ilNext").textContent = n + 1 < step.cards.length ? "Next card" : "Start the challenge";
    } else if (n + 1 < step.cards.length) learn(step, s, n + 1);
    else quiz(mix(step.cards), step.cards, s);
  };
}

function quiz(queue, pool, s, n = 0, streak = 0, misses = 0) {
  const c = queue[n];
  if (!c) return finish(s, misses);
  const opts = mix([c, ...mix(pool.filter(o => o !== c)).slice(0, 2)]);
  view(`<button id="ilBack">Back to path</button><div class="il-card">
    <small>${n + 1} of ${queue.length}${streak > 1 ? ` · ${streak} in a row!` : ""}</small>
    <h3>${c.def}. Which term is this?</h3>
    ${opts.map((o, i) => `<button class="il-opt" data-n="${i}">${o.term}</button>`).join("")}<div id="ilX" aria-live="polite"></div></div>`);
  $("#ilBack").onclick = path;
  document.querySelectorAll(".il-opt").forEach(b => b.onclick = () => {
    const pick = opts[b.dataset.n], ok = pick === c;
    document.querySelectorAll(".il-opt").forEach(x => { x.disabled = true; if (opts[x.dataset.n] === c) x.classList.add("yes"); });
    if (!ok) { b.classList.add("no"); queue.push(c); }
    // A repeat inside the same run doesn't raise mastery.
    if (queue.indexOf(c) === n) grade(c, ok);
    $("#ilX").innerHTML = `<p class="il-note">${ok ? "Nice!" : `<b>${pick.term}</b> means: ${pick.def}.<br><b>${c.term}</b> example: ${c.ex}. You'll see this one again.`}</p><button class="il-go" id="ilNext">Continue</button>`;
    $("#ilNext").onclick = () => quiz(queue, pool, s, n + 1, ok ? streak + 1 : 0, misses + (ok ? 0 : 1));
  });
}

function finish(s, misses) {
  const stars = misses === 0 ? 3 : misses <= 2 ? 2 : 1;
  if (s !== null) { data.stars[s] = Math.max(stars, data.stars[s] || 0); save(); window.f4gBurst?.(innerWidth / 2, innerHeight / 2, 40, 220); }
  view(`<div class="il-card" style="text-align:center"><h2>${s === null ? "Review done" : s === "boss" ? "Barn boss beaten!" : "Step cleared!"}</h2>
    <p class="il-stars">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</p><p>${misses ? `You missed ${misses}. They'll come back in Review.` : "No misses."}</p>
    <button class="il-go" id="ilBack">Back to path</button></div>`);
  $("#ilBack").onclick = path;
}

function addTab() {
  const bar = $("#unitTabs"), title = $(".unit-view-head h1");
  if (!bar || !title || !auth.currentUser || bar.querySelector(".il-tab")) return;
  const slug = title.textContent.replace(/^Unit\s*\d+\s*:?\s*/i, "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
  if (!UNITS[slug] || !bar.textContent.includes("Practice questions")) return;
  if (key !== slug || !$("#unitPane .il")) open = false;
  const btn = document.createElement("button");
  btn.className = "unit-tab il-tab" + (open ? " active" : "");
  btn.innerHTML = "<span>Learning path</span>";
  btn.onclick = async () => {
    window.switchUnitTab("activity"); // stops the video/article timer
    open = true; key = slug; steps = parse(UNITS[slug]);
    bar.querySelectorAll(".unit-tab").forEach(t => t.classList.toggle("active", t.classList.contains("il-tab")));
    view("Loading your path...");
    await load();
    if (key === slug) path();
  };
  bar.appendChild(btn);
}
new MutationObserver(addTab).observe($("#lessonViewContent"), { childList: true, subtree: true });

document.head.insertAdjacentHTML("beforeend", `<style>
.il{max-width:640px}
.il button{font:700 14px Montserrat,sans-serif;cursor:pointer;border-radius:999px;border:1.5px solid #b9d3e8;background:#fff;color:#0f5f8c;padding:9px 16px}
.il button.il-go{background:#0f5f8c;border-color:#0f5f8c;color:#fff}
.il-top{display:flex;justify-content:space-between;align-items:center}
.il-path{list-style:none;padding:0}
.il-path li{margin-top:16px}
.il button.il-node{display:flex;align-items:center;gap:14px;border:0;background:none;padding:0;text-align:left;color:#0a1a2b}
.il-node>span{display:grid;place-items:center;width:66px;height:62px;flex-shrink:0;border-radius:50%;background:#167db5;color:#fff;font-size:22px;box-shadow:0 7px 0 #0f5f8c}
.il-node.done>span{background:#059669;box-shadow:0 7px 0 #047857}
.il-node.locked{opacity:.5;cursor:default}
.il-node.now>span{outline:5px solid #bae6fd}
.il-node small{display:block;color:#4a6c8c;margin-top:3px}
.il-card{background:#fff;border-radius:22px;padding:26px;border:1px solid #dbe8f4;margin-top:12px}
.il-card h2,.il-card h3{margin:8px 0 16px;line-height:1.4}
.il-card p{line-height:1.6;margin-bottom:14px}
.il-note{background:#eef7fd;border-radius:14px;padding:14px}
.il button.il-opt{display:block;width:100%;text-align:left;border-radius:14px;margin-bottom:10px;padding:14px 16px}
.il button.il-opt.yes{background:#dcfce7;border-color:#059669}
.il button.il-opt.no{background:#fee2e2;border-color:#dc2626}
.il-stars{font-size:40px;color:#f59e0b}
</style>`);
