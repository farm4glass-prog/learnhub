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
Secondary diversity dimension|A trait that can change over life|Education level`,
"economics": `
#How economies work
Scarcity|Limited resources force people and nations to choose|Not every want can be met
GDP|Total value of goods and services produced inside a country in a period|A foreign-owned factory in the U.S. counts
Seller's market|Demand is high and supply is limited|A sold-out sneaker
Buyer's market|Supply is high and demand is weak|Many homes for sale, few shoppers
Recession|A slowdown with less spending and rising unemployment|Businesses cut production`,
"pricing": `
#Pricing moves
Price skimming|Start high, then lower the price over time|A new game console
Price fixing|Competitors illegally agree on what to charge|Two gas stations set one price together
Cost-plus pricing|Add a set markup to the unit cost|A $10 item plus 40%
Price floor|A minimum price, usually set by government|Minimum wage
Price ceiling|A maximum price, usually set by government|Rent control`,
"financial-analysis": `
#Reading the money
Income statement|Shows revenue and expenses over a period of time|This year's profit report
Balance sheet|Shows assets, liabilities and equity at one point in time|Finances on December 31
Gross profit|Revenue minus cost of goods sold|$100 in sales minus $60 in product cost
Net profit|What remains after all expenses|Money left after rent and salaries too
Accounts receivable|Money customers still owe the business|An unpaid invoice you sent`,
"operations": `
#Ordering supplies
Standing order|A set amount delivered at regular intervals|Milk every Monday
Advance order|Placed early for delivery at a later date|Booking spring stock in January
Seasonal order|Goods needed only at certain times of year|Beach chairs
Open order|The vendor offering the best terms fills it|Comparing price and delivery time
Blanket order|One order covering many different products a business needs|A yearly all-supplies deal`,
"information-management": `
#Making sense of data
Descriptive analytics|Turns past data into useful summaries|Last month's sales report
Predictive analytics|Uses data to forecast what will happen|Estimating December demand
Prescriptive analytics|Forecasts and also recommends an action|Suggesting how much to reorder
Median|The middle value in a sorted list|5 in the set 2, 5, 9
Mode|The value that appears most often|4 in the set 4, 4, 7`,
"communications": `
#Getting the message across
Feedback|The receiver's response to a message|Asking a question back
Barrier|Anything that gets in the way of a message|Loud noise
Channel|The method used to deliver a message|Email
Setting|Where an exchange takes place|A meeting room
Active listening|Staying engaged to grasp the speaker's main point|Restating what you heard`,
"customer-relations": `
#Keeping customers
Brand promise|The experience a customer can always expect from a company|Fast, friendly service every visit
Touchpoint|Any moment a customer interacts with a business|Visiting the website
Customer lifetime value|Predicted profit from a whole customer relationship|Years of weekly coffee
Net promoter score|Loyalty measured by willingness to recommend|"Would you tell a friend?"
Customer loyalty|Ongoing preference for one business|Returning again and again`,
"market-planning": `
#Planning the market
SWOT analysis|Reviews strengths, weaknesses, opportunities and threats|A yearly business checkup
PEST analysis|Studies political, economic, social and technological forces|Checking new laws and trends
Target market|The specific group a business aims to attract|Teen athletes
Geographic segmentation|Grouping customers by location|Coastal vs. inland shoppers
Psychographic segmentation|Grouping customers by lifestyle and personality|Eco-minded buyers`,
"entrepreneurship": `
#Protecting ideas
Trademark|Protects a word, symbol or phrase that identifies a brand|A logo
Patent|Gives an inventor exclusive rights to an invention for a limited time|A new kind of engine
Copyright|Protects original creative works|A song
Trade secret|Valuable information a business keeps confidential|A secret recipe
Confidentiality agreement|A promise not to disclose private information|An employee signs before seeing formulas`,
"human-resource-management": `
#How companies are organized
Vertical organization|A hierarchy with a clear chain of command|Orders pass down level by level
Horizontal organization|Self-managing teams share decision making|A team sets its own goals
Matrix organization|Workers answer to more than one leader|A designer on two project teams
Middle management|Carries out top leaders' plans, often by running departments|A marketing department head
Total rewards|Pay, benefits, balance, recognition and development combined|Salary plus training and time off`,
"marketing": `
#The five utilities
Form utility|Value added by turning materials into a usable product|Wheat becomes bread
Place utility|Value added by having a product where buyers want it|A vending machine at the gym
Time utility|Value added by offering a product when buyers want it|A 24-hour store
Possession utility|Value added by making it easier to own a product|Offering payment plans
Information utility|Value added by telling buyers about a product|A helpful label
#The marketing mix
Product|The mix element covering the item itself, including its warranty|Adding a new flavor
Price|The mix element covering what customers pay|Setting a student rate
Place|The mix element covering where a product is sold|Choosing online only
Promotion|The mix element covering how customers hear about an offer|Running ads
Marketing concept|Succeeding by satisfying customer needs|Designing around user complaints`,
"professional-development": `
#Goals
Specific goal|States exactly what will be achieved|"Improve my cluster exam score"
Measurable goal|Can be tracked with numbers|"Score 80 or higher"
Time-bound goal|Has a deadline|"By the district conference"
Strategic goal|A long-term aim, usually over a year|A five-year expansion
Tactical goal|A short-term aim, usually under a year|This quarter's sign-ups`,
"strategic-management": `
#Running the business
Planning|Setting objectives and deciding how to reach them|Writing next year's strategy
Organizing|Arranging people and resources to carry out plans|Assigning team roles
Directing|Leading and motivating employees|Coaching staff
Controlling|Comparing results with standards and adjusting|Reviewing monthly sales against targets
Enterprise risk management|Identifying and handling risks across the whole organization|Ranking threats and planning responses`
};

// Other spellings of unit titles that should open the same path.
const ALIASES = { "communication": "communications", "hrm": "human-resource-management",
  "human-resources-management": "human-resource-management",
  "financial-analysis-financial-intelligence": "financial-analysis" };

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
  if (!view(`<div class="il-bar"><i style="width:${done / steps.length * 100}%"></i></div><div class="il-top"><b>${done} of ${steps.length} steps cleared</b>
    ${due.length ? `<button id="ilDue">Review ${due.length} due</button>` : ""}</div>
    <ol class="il-path">${nodes.map((s, i) => {
      const stars = data.stars[s.boss ? "boss" : i];
      const locked = s.boss ? done < steps.length : i > 0 && !data.stars[i - 1];
      return `<li style="--x:${[0, 1, 2, 1][i % 4]}">
        <button class="il-node ${stars ? "done" : locked ? "locked" : "now"}" data-i="${i}" ${locked ? "disabled" : ""}>
        <span>${stars ? "✓" : !locked ? window.farmIcon?.("goat") || i + 1 : i + 1}</span><div><b>${s.title}</b>
        <small>${stars ? "★".repeat(stars) + "☆".repeat(3 - stars) : locked ? "Locked" : "Your goat is here"} · ${s.boss ? 10 : s.cards.length} cards</small></div></button></li>`;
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
    if (ok) window.f4gBurstFrom?.(b, 16 + streak * 6);
    else { b.classList.add("no"); queue.push(c); }
    // A repeat inside the same run doesn't raise mastery.
    if (queue.indexOf(c) === n) grade(c, ok);
    $("#ilX").innerHTML = `<p class="il-note">${ok ? ["Nice!", "Goat behavior!", "You're on a roll!"][Math.min(2, streak)] : `<b>${pick.term}</b> means: ${pick.def}.<br><b>${c.term}</b> example: ${c.ex}. You'll see this one again.`}</p><button class="il-go" id="ilNext">Continue</button>`;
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
  let slug = title.textContent.replace(/^Unit\s*\d+\s*:?\s*/i, "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
  slug = ALIASES[slug] || slug;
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
.il{max-width:760px;margin:0 auto}
.il button{font-size:16px}
.il-bar{height:14px;background:#dbeafe;border-radius:99px;overflow:hidden;margin:8px 0 14px}
.il-bar i{display:block;height:100%;background:linear-gradient(90deg,#167db5,#38bdf8);transition:width .5s}
.il-path li{margin:30px 0 0 calc(var(--x) * min(120px,9vw))}
.il button.il-node{gap:22px;font-size:19px}
.il-node>span{width:104px;height:96px;font-size:36px;box-shadow:0 10px 0 #0f5f8c}
.il-node.done>span{box-shadow:0 10px 0 #047857}
.il-node small{font-size:14px;color:#4a6c8c}
.il-node.now>span{animation:il-hop 1.4s ease-in-out infinite}
.il-node:not(:disabled):hover>span{filter:brightness(1.12)}
.il-card{padding:40px;text-align:center;animation:il-in .3s ease}
.il-card h2{font-size:34px}.il-card h3{font-size:23px}.il-card p{font-size:18px}
.il button.il-opt{font-size:18px;padding:19px 22px}
.il-stars{animation:il-in .6s ease}.il-card p.il-stars{font-size:64px}
@keyframes il-hop{50%{transform:translateY(-9px)}}
@keyframes il-in{from{opacity:0;transform:scale(.92)}}
@media(max-width:600px){.il-card{padding:22px}.il-node>span{width:78px;height:72px;font-size:28px}.il button.il-node{font-size:16px;gap:14px}}
@media(prefers-reduced-motion:reduce){.il *{animation:none!important}}
</style>`);
