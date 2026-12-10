/* =========================================================================
   FARM4GLASS — cards.js   (Farm Cards: packs, binder, trading market)
   Load as a module AFTER script.js and farm-closet.js:
     <script type="module" src="cards.js"></script>
   Needs: <div id="cards" class="tab-content hidden"><div id="cardsContent"></div></div>
          and a nav button with id="nav-cards" calling showTab('cards').
   Firestore:  cards/{uid}      one wallet + inventory doc per member
               cardListings/{id} open market listings (see firestore-rules-cards.txt)
   ========================================================================= */
import { getApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, collection, getDocs, query, where, limit,
  runTransaction, writeBatch, increment, arrayUnion, serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

const app = getApp();
const auth = getAuth(app);
const db = getFirestore(app);

/* ------------------------------------------------------------------ CONFIG */
const XP_PER_PACK   = 100;   // one pack unlocks every 100 lifetime XP
const COINS_PER_PACK = 10;   // opening a pack also pays a few coins so the market has money in it
const START_COINS   = 50;
const MARKET_TAX_PCT = 5;    // seller keeps 95% (integer math so it matches the Firestore rules exactly)
const payout = price => Math.floor(price * (100 - MARKET_TAX_PCT) / 100);
const RARITY = {
  common:    { label: "Common",    bank: 5,   min: 5,   max: 60 },
  rare:      { label: "Rare",      bank: 15,  min: 15,  max: 200 },
  epic:      { label: "Epic",      bank: 50,  min: 50,  max: 600 },
  legendary: { label: "Legendary", bank: 150, min: 150, max: 2000 }
};
// Every 5th pack you open is a Barn Pack, every 10th is a Golden Pack.
const PACKS = {
  seedling: { name: "Seedling Pack", n: 3, odds: { common: 78, rare: 18, epic: 3.5, legendary: 0.5 }, art: "🌱" },
  barn:     { name: "Barn Pack",     n: 4, odds: { common: 55, rare: 33, epic: 10,  legendary: 2   }, art: "🌾" },
  golden:   { name: "Golden Pack",   n: 5, odds: { common: 0,  rare: 60, epic: 32,  legendary: 8   }, art: "✨" }
};

/* ------------------------------------------------------------------ CARDS
   Edit freely. id must be unique and contain only a-z, 0-9, dashes.
   r: c = common, r = rare, e = epic, l = legendary                          */
const SETS = [
  { id: "marketing", name: "Marketing", color: "#e11d6a", cards: [
    ["pitch-chick", "Pitch Chick", "🐥", "c", "Marketing mix: product, price, place and promotion."],
    ["segment-sheep", "Segment Sheep", "🐑", "c", "Market segmentation divides a market into groups with shared needs."],
    ["brand-bull", "Brand Bull", "🐂", "c", "A brand is the name, symbol or design that identifies a seller's products."],
    ["target-turkey", "Target Turkey", "🦃", "r", "A target market is the specific group of customers a business aims to reach."],
    ["promo-pig", "Promo Pig", "🐖", "r", "Promotion is communication that informs, persuades or reminds customers."],
    ["positioning-peacock", "Positioning Peacock", "🦚", "e", "Positioning is the image of a product in customers' minds compared with competitors."] ] },
  { id: "finance", name: "Finance", color: "#0d9488", cards: [
    ["budget-bunny", "Budget Bunny", "🐇", "c", "A budget is a plan for income and expenses over a period of time."],
    ["interest-mouse", "Interest Mouse", "🐁", "c", "Interest is the cost of borrowing money or the reward for saving it."],
    ["credit-crow", "Credit Crow", "🐦‍⬛", "c", "Credit is the ability to buy now and pay later."],
    ["asset-ant", "Asset Ant", "🐜", "r", "An asset is something of value that a business owns."],
    ["liability-llama", "Liability Llama", "🦙", "r", "A liability is a debt or obligation a business owes."],
    ["equity-elk", "Equity Elk", "🦌", "e", "Equity is what is left for the owners: assets minus liabilities."] ] },
  { id: "hospitality", name: "Hospitality & Tourism", color: "#f97316", cards: [
    ["hotel-hen", "Hotel Hen", "🐔", "c", "Lodging is a place to stay, and a major segment of hospitality."],
    ["tourist-tortoise", "Tourist Tortoise", "🐢", "c", "Tourism is travel for leisure, business or other purposes."],
    ["concierge-cat", "Concierge Cat", "🐈", "c", "A concierge helps guests with services and recommendations."],
    ["occupancy-owl", "Occupancy Owl", "🦉", "r", "Occupancy rate is the percentage of available rooms that are occupied."],
    ["service-swan", "Service Swan", "🦢", "r", "Customer service is help given before, during and after a purchase."],
    ["revpar-raccoon", "RevPAR Raccoon", "🦝", "e", "RevPAR is revenue per available room."] ] },
  { id: "management", name: "Business Management", color: "#4f46e5", cards: [
    ["delegate-duck", "Delegate Duck", "🦆", "c", "Delegating means assigning tasks and authority to others."],
    ["policy-penguin", "Policy Penguin", "🐧", "c", "A policy is a guideline that directs decisions and actions."],
    ["plan-pony", "Plan Pony", "🐴", "c", "The management functions are planning, organizing, leading and controlling."],
    ["ethics-elephant", "Ethics Elephant", "🐘", "r", "Ethics are the principles of right and wrong that guide business behavior."],
    ["chain-bison", "Chain-of-Command Bison", "🦬", "r", "The chain of command is the line of authority from top to bottom."],
    ["leader-lion", "Leader Lion", "🦁", "e", "Leadership is influencing others to work toward a goal."] ] },
  { id: "entrepreneurship", name: "Entrepreneurship", color: "#ca8a04", cards: [
    ["idea-flamingo", "Idea Flamingo", "🦩", "c", "An entrepreneur starts and runs a business and accepts the risk."],
    ["risk-rooster", "Risk Rooster", "🐓", "c", "Risk is the chance of loss; the reward is the chance of profit."],
    ["startup-squirrel", "Startup Squirrel", "🐿️", "c", "Startup costs are the one-time expenses needed to open a business."],
    ["profit-panda", "Profit Panda", "🐼", "r", "Profit is revenue minus expenses."],
    ["plan-parrot", "Business Plan Parrot", "🦜", "r", "A business plan is a written document describing goals and how to reach them."],
    ["venture-unicorn", "Venture Unicorn", "🦄", "e", "Venture capital is money invested in high-growth startups in exchange for ownership."] ] },
  { id: "pfl", name: "Personal Financial Literacy", color: "#2563eb", cards: [
    ["savings-bee", "Savings Bee", "🐝", "c", "Savings is money set aside for future use."],
    ["debit-duckling", "Debit Duckling", "🐤", "c", "A debit card pays directly from your checking account."],
    ["score-fox", "Credit Score Fox", "🦊", "c", "A credit score (300 to 850) estimates how likely you are to repay debt."],
    ["compound-cow", "Compound Cow", "🐄", "r", "Compound interest is interest earned on both the principal and past interest."],
    ["insurance-hedgehog", "Insurance Hedgehog", "🦔", "r", "Insurance transfers the risk of a loss in exchange for a premium."],
    ["diversify-dolphin", "Diversify Dolphin", "🐬", "e", "Diversification spreads investments out to reduce risk."] ] },
  { id: "legends", name: "Farm Legends", color: "#b45309", cards: [
    ["golden-goat", "The Golden Goat", "🐐", "l", "The top of the Farm4Glass levels. Few ever get here."],
    ["golden-goose", "The Golden Goose", "🪿", "l", "Lays a golden study streak, one day at a time."],
    ["champion-stallion", "Champion Stallion", "🐎", "l", "Won every roleplay it ever entered."] ] }
];
const R_KEY = { c: "common", r: "rare", e: "epic", l: "legendary" };
const CARDS = {}; const CARD_LIST = [];
SETS.forEach(s => s.cards.forEach(([id, name, art, r, fact]) => {
  const c = { id, name, art, rarity: R_KEY[r], fact, set: s.id, setName: s.name, color: s.color };
  CARDS[id] = c; CARD_LIST.push(c);
}));
const BY_RARITY = { common: [], rare: [], epic: [], legendary: [] };
CARD_LIST.forEach(c => BY_RARITY[c.rarity].push(c));

/* ------------------------------------------------------------------ STATE */
const S = { uid: null, name: "", xp: 0, w: null, view: "packs", listings: [], mine: [], filter: { set: "", rarity: "", q: "" }, busy: false };
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const notice = (t, s) => (window.f4gNotice ? window.f4gNotice(t, s || "") : console.log(t, s));
const owned = id => (S.w?.inv?.[id] || 0);

function packsAvailable() { return Math.max(0, Math.floor(S.xp / XP_PER_PACK) + (S.w.bonusPacks || 0) - (S.w.packsOpened || 0)); }
function nextTier() { const n = (S.w.packsOpened || 0) + 1; return n % 10 === 0 ? "golden" : n % 5 === 0 ? "barn" : "seedling"; }
function xpToNextPack() { return XP_PER_PACK - (S.xp % XP_PER_PACK); }

function rollCard(odds) {
  let t = Math.random() * 100, pick = "common";
  for (const k of ["legendary", "epic", "rare", "common"]) { if (t < odds[k]) { pick = k; break; } t -= odds[k]; }
  if (!odds[pick]) pick = "rare";
  const pool = BY_RARITY[pick];
  return pool[Math.floor(Math.random() * pool.length)];
}

/* ------------------------------------------------------------------ DATA */
async function loadAll() {
  const [u, w] = await Promise.all([getDoc(doc(db, "users", S.uid)), getDoc(doc(db, "cards", S.uid))]);
  S.xp = u.exists() ? (u.data().xp || 0) : 0;
  S.name = (u.exists() && u.data().displayName) || auth.currentUser?.displayName || "Member";
  if (!w.exists()) {
    const fresh = { uid: S.uid, displayName: S.name, coins: START_COINS, packsOpened: 0, bonusPacks: 0, setsClaimed: [], inv: {} };
    await setDoc(doc(db, "cards", S.uid), fresh);
    S.w = fresh;
  } else {
    S.w = { coins: 0, packsOpened: 0, bonusPacks: 0, setsClaimed: [], inv: {}, ...w.data() };
  }
}
async function loadMarket() {
  const snap = await getDocs(query(collection(db, "cardListings"), where("status", "==", "open"), limit(150)));
  const all = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  S.listings = all.filter(l => l.sellerUid !== S.uid && CARDS[l.cardId]);
  S.mine = all.filter(l => l.sellerUid === S.uid && CARDS[l.cardId]);
}
// Money from your sold cards is collected on your side (members can only write their own wallet).
async function claimSales() {
  const snap = await getDocs(query(collection(db, "cardListings"), where("sellerUid", "==", S.uid), where("status", "==", "sold")));
  const pending = snap.docs.filter(d => !d.data().claimed);
  if (!pending.length) return;
  let total = 0;
  for (const d of pending.slice(0, 100)) {      // one listing per write: the rules check each payout exactly
    const gain = payout(d.data().price);
    const batch = writeBatch(db);
    batch.update(d.ref, { claimed: true });
    batch.update(doc(db, "cards", S.uid), { coins: increment(gain) });
    await batch.commit();
    total += gain;
  }
  notice(`💰 +${total} coins`, `${pending.length} of your cards sold while you were away.`);
  await loadAll();
}

/* ------------------------------------------------------------------ ACTIONS */
async function guard(fn) {
  if (S.busy) return; S.busy = true;
  try { await fn(); } catch (e) { console.error(e); notice("Something went wrong", esc(e.message || "Try again.")); }
  finally { S.busy = false; }
}

function startOpen() {
  guard(async () => {
    if (packsAvailable() < 1) return;
    const tier = nextTier(), P = PACKS[tier];
    const pulled = Array.from({ length: P.n }, () => rollCard(P.odds));
    const upd = { packsOpened: increment(1), coins: increment(COINS_PER_PACK) };
    const counts = {}; pulled.forEach(c => counts[c.id] = (counts[c.id] || 0) + 1);
    Object.entries(counts).forEach(([id, n]) => upd["inv." + id] = increment(n));
    await updateDoc(doc(db, "cards", S.uid), upd);
    const before = { ...(S.w.inv || {}) };
    await loadAll();
    showReveal(tier, pulled, before);
  });
}

function sellDupes(cardId) {
  guard(async () => {
    const c = CARDS[cardId], n = owned(cardId) - 1;
    if (n < 1) return;
    const gain = n * RARITY[c.rarity].bank;
    await updateDoc(doc(db, "cards", S.uid), { coins: increment(gain), ["inv." + cardId]: increment(-n) });
    notice(`Sold ${n} extra ${esc(c.name)}`, `+${gain} coins`);
    await loadAll(); closeModal(); render();
  });
}

function listCard(cardId, price) {
  guard(async () => {
    const c = CARDS[cardId], R = RARITY[c.rarity];
    price = Math.round(Number(price));
    if (!(price >= R.min && price <= R.max)) throw new Error(`${R.label} cards can be listed for ${R.min} to ${R.max} coins.`);
    if (owned(cardId) < 1) throw new Error("You don't have that card.");
    const ref = doc(collection(db, "cardListings"));
    const b = writeBatch(db);
    b.set(ref, { sellerUid: S.uid, sellerName: S.name, cardId, price, status: "open", claimed: false, createdAt: serverTimestamp() });
    b.update(doc(db, "cards", S.uid), { ["inv." + cardId]: increment(-1) });
    await b.commit();
    notice("Listed on the market", `${esc(c.name)} for ${price} coins`);
    await loadAll(); closeModal(); S.view = "mine"; await loadMarket(); render();
  });
}

function cancelListing(id) {
  guard(async () => {
    const l = S.mine.find(x => x.id === id); if (!l) return;
    await runTransaction(db, async tx => {
      const ref = doc(db, "cardListings", id), snap = await tx.get(ref);
      if (!snap.exists() || snap.data().status !== "open") throw new Error("That listing already sold.");
      tx.update(ref, { status: "cancelled" });
      tx.update(doc(db, "cards", S.uid), { ["inv." + l.cardId]: increment(1) });
    });
    notice("Listing cancelled", "The card is back in your binder.");
    await loadAll(); await loadMarket(); render();
  });
}

function buyListing(id) {
  guard(async () => {
    await runTransaction(db, async tx => {
      const lref = doc(db, "cardListings", id), wref = doc(db, "cards", S.uid);
      const [ls, ws] = await Promise.all([tx.get(lref), tx.get(wref)]);
      if (!ls.exists() || ls.data().status !== "open") throw new Error("Someone else got that card first.");
      const l = ls.data();
      if (l.sellerUid === S.uid) throw new Error("That's your own listing.");
      if ((ws.data().coins || 0) < l.price) throw new Error("Not enough coins.");
      tx.update(lref, { status: "sold", buyerUid: S.uid, soldAt: serverTimestamp() });
      tx.update(wref, { coins: increment(-l.price), ["inv." + l.cardId]: increment(1) });
    });
    const l = S.listings.find(x => x.id === id);
    notice("Card bought!", l ? `${esc(CARDS[l.cardId].name)} is in your binder.` : "");
    window.f4gBurst?.(innerWidth / 2, innerHeight / 3, 30);
    await loadAll(); await loadMarket(); render();
  });
}

function claimSet(setId) {
  guard(async () => {
    const set = SETS.find(s => s.id === setId);
    if (!set.cards.every(([id]) => owned(id) > 0) || S.w.setsClaimed.includes(setId)) return;
    await updateDoc(doc(db, "cards", S.uid), { bonusPacks: increment(1), setsClaimed: arrayUnion(setId) });
    window.f4gBurst?.(innerWidth / 2, innerHeight / 3, 50);
    notice(`🏅 ${esc(set.name)} complete!`, "You earned a bonus pack.");
    await loadAll(); render();
  });
}

/* ------------------------------------------------------------------ VIEWS */
function cardHTML(c, o = {}) {
  const cls = ["fc", "fc-" + c.rarity];
  if (o.locked) cls.push("fc-locked");
  if (o.flip) cls.push("fc-down");
  const holo = c.rarity === "epic" || c.rarity === "legendary" ? '<i class="fc-holo"></i>' : "";
  return `<div class="${cls.join(" ")}" style="--c:${c.color}" ${o.attrs || ""}>
    <div class="fc-face fc-front">${holo}
      <div class="fc-top"><span>${esc(c.setName)}</span><b>${RARITY[c.rarity].label}</b></div>
      <div class="fc-art"><span>${o.locked ? "❔" : c.art}</span></div>
      <div class="fc-name">${o.locked ? "???" : esc(c.name)}</div>
      ${o.locked ? "" : `<div class="fc-fact">${esc(c.fact)}</div>`}
      ${o.count > 1 ? `<span class="fc-count">×${o.count}</span>` : ""}
    </div><div class="fc-face fc-back"><span>🐐</span><small>Farm4Glass</small></div></div>`;
}

function render() {
  const root = $("cardsContent"); if (!root || !S.w) return;
  const have = CARD_LIST.filter(c => owned(c.id) > 0).length;
  const avail = packsAvailable();
  const tab = (id, label) => `<button class="fcx-tab ${S.view === id ? "on" : ""}" data-act="view" data-v="${id}">${label}</button>`;
  root.innerHTML = `
    <div class="fcx-stats">
      <div class="fcx-stat"><span>🪙</span><b>${S.w.coins}</b><small>Card Coins</small></div>
      <div class="fcx-stat"><span>📦</span><b>${avail}</b><small>Packs ready</small></div>
      <div class="fcx-stat"><span>🃏</span><b>${have}/${CARD_LIST.length}</b><small>Cards collected</small></div>
    </div>
    <div class="fcx-tabs">${tab("packs", "Packs")}${tab("binder", "Binder")}${tab("market", "Market")}${tab("mine", `My listings${S.mine.length ? " (" + S.mine.length + ")" : ""}`)}</div>
    <div id="fcxBody">${S.view === "packs" ? packsView(avail) : S.view === "binder" ? binderView() : S.view === "market" ? marketView() : mineView()}</div>`;
}

function packsView(avail) {
  const tier = nextTier(), P = PACKS[tier];
  const next = tier === "golden" ? "" : "";
  const pct = Math.round(((S.xp % XP_PER_PACK) / XP_PER_PACK) * 100);
  return `<div class="fcx-packs">
    <div class="fcx-pack fcx-${tier} ${avail ? "ready" : "locked"}">
      <div class="fcx-pack-art"><span>${P.art}</span><b>${P.name}</b><small>${P.n} cards</small></div>
    </div>
    <div class="fcx-pack-info">
      <h3>${avail ? `${avail} pack${avail > 1 ? "s" : ""} ready to open` : "No packs ready yet"}</h3>
      <p>Earn a new pack every <b>${XP_PER_PACK} XP</b>. You are ${xpToNextPack()} XP away from the next one.</p>
      <div class="fcx-bar"><i style="width:${pct}%"></i></div>
      <button class="fcx-btn" data-act="open" ${avail ? "" : "disabled"}>${avail ? "Open " + P.name : "Study to earn a pack"}</button>
      <p class="fcx-fine">Every 5th pack you open is a Barn Pack and every 10th is a Golden Pack. Completing a whole set gives a bonus pack. ${next}</p>
      <div class="fcx-odds">${Object.entries(PACKS).map(([k, p]) => `<span><b>${p.name}</b> ${Object.entries(p.odds).filter(([, v]) => v).map(([r, v]) => RARITY[r].label + " " + v + "%").join(" · ")}</span>`).join("")}</div>
    </div></div>`;
}

function binderView() {
  return SETS.map(s => {
    const got = s.cards.filter(([id]) => owned(id) > 0).length, done = got === s.cards.length;
    const claimed = S.w.setsClaimed.includes(s.id);
    return `<section class="fcx-set"><div class="fcx-set-head" style="--c:${s.color}">
      <h3>${esc(s.name)}</h3><span>${got}/${s.cards.length}</span>
      ${done && !claimed ? `<button class="fcx-btn sm" data-act="claimset" data-s="${s.id}">Claim bonus pack</button>` : done ? "<em>Set complete ✓</em>" : ""}
    </div><div class="fcx-grid">${s.cards.map(([id]) => { const c = CARDS[id], n = owned(id);
      return cardHTML(c, { locked: !n, count: n, attrs: `data-act="card" data-id="${id}"` }); }).join("")}</div></section>`;
  }).join("");
}

function marketView() {
  const f = S.filter;
  const rows = S.listings.filter(l => { const c = CARDS[l.cardId];
    return (!f.set || c.set === f.set) && (!f.rarity || c.rarity === f.rarity) && (!f.q || c.name.toLowerCase().includes(f.q.toLowerCase()));
  }).sort((a, b) => a.price - b.price);
  return `<div class="fcx-filters">
      <input id="fcxQ" placeholder="Search cards" value="${esc(f.q)}">
      <select id="fcxSet"><option value="">All sets</option>${SETS.map(s => `<option value="${s.id}" ${f.set === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select>
      <select id="fcxRar"><option value="">All rarities</option>${Object.entries(RARITY).map(([k, r]) => `<option value="${k}" ${f.rarity === k ? "selected" : ""}>${r.label}</option>`).join("")}</select>
      <button class="fcx-btn sm ghost" data-act="refresh">Refresh</button></div>
    ${rows.length ? `<div class="fcx-listings">${rows.map(l => { const c = CARDS[l.cardId], need = owned(l.cardId) === 0;
      return `<div class="fcx-listing">${cardHTML(c, { attrs: `data-act="card-view" data-id="${c.id}"` })}
        <div class="fcx-l-info"><b>${esc(c.name)}</b><small>Seller: ${esc(l.sellerName)}</small>${need ? '<em class="fcx-new">New for your binder</em>' : `<small>You own ${owned(l.cardId)}</small>`}
        <button class="fcx-btn sm" data-act="buy" data-id="${l.id}" ${S.w.coins < l.price ? "disabled" : ""}>🪙 ${l.price} · Buy</button></div></div>`; }).join("")}</div>`
      : '<p class="fcx-empty">No listings match. Be the first to list a card from your binder!</p>'}`;
}

function mineView() {
  return S.mine.length ? `<div class="fcx-listings">${S.mine.map(l => { const c = CARDS[l.cardId];
    return `<div class="fcx-listing">${cardHTML(c)}<div class="fcx-l-info"><b>${esc(c.name)}</b><small>Listed for ${l.price} coins</small>
      <small>You get ${payout(l.price)} after the ${MARKET_TAX_PCT}% market fee</small>
      <button class="fcx-btn sm ghost" data-act="cancel" data-id="${l.id}">Cancel listing</button></div></div>`; }).join("")}</div>`
    : '<p class="fcx-empty">You have nothing listed. Open a card in your Binder and choose "List on market".</p>';
}

/* ------------------------------------------------------------------ MODALS */
function modal(html) {
  closeModal();
  const m = document.createElement("div"); m.className = "fcx-modal"; m.id = "fcxModal";
  m.innerHTML = `<div class="fcx-modal-box">${html}</div>`;
  m.addEventListener("click", e => { if (e.target === m) closeModal(); });
  document.body.appendChild(m);
}
function closeModal() { $("fcxModal")?.remove(); }

function cardModal(id) {
  const c = CARDS[id], n = owned(id), R = RARITY[c.rarity];
  modal(`<button class="fcx-x" data-act="closemodal" aria-label="Close">×</button>
    <div class="fcx-m-card">${cardHTML(c)}</div>
    <div class="fcx-m-side"><h3>${esc(c.name)}</h3><p>${R.label} · ${esc(c.setName)}</p><p>You own <b>${n}</b></p>
    ${n ? `<label>List on the market (${R.min}–${R.max} coins)
        <input id="fcxPrice" type="number" min="${R.min}" max="${R.max}" value="${R.bank * 2}"></label>
      <button class="fcx-btn" data-act="list" data-id="${id}">List on market</button>
      ${n > 1 ? `<button class="fcx-btn ghost" data-act="sell" data-id="${id}">Sell ${n - 1} extra to the bank (+${(n - 1) * R.bank})</button>` : ""}`
      : "<p>Open packs or buy this on the market to add it to your binder.</p>"}</div>`);
}

function showReveal(tier, pulled, before) {
  const P = PACKS[tier]; let left = pulled.length, step = "sealed";
  const seen = { ...before };
  const ov = document.createElement("div"); ov.className = "fcx-reveal"; ov.id = "fcxReveal";
  const draw = () => {
    ov.innerHTML = step === "sealed"
      ? `<div class="fcx-pack big fcx-${tier} ready" data-act="tear"><div class="fcx-pack-art"><span>${P.art}</span><b>${P.name}</b></div></div><p class="fcx-tip">Tap the pack to tear it open</p>`
      : `<div class="fcx-reveal-row">${pulled.map((c, i) => { const isNew = !seen[c.id]; seen[c.id] = (seen[c.id] || 0) + 1;
          return `<div class="fcx-slot" data-act="flip" style="--i:${i}">${cardHTML(c, { flip: true })}${isNew ? '<em class="fcx-new">NEW</em>' : ""}</div>`; }).join("")}</div>
        <p class="fcx-tip">${left ? "Tap each card to flip it" : `Added to your binder · +${COINS_PER_PACK} coins`}</p>
        <div class="fcx-reveal-btns"><button class="fcx-btn ghost" data-act="flipall" ${left ? "" : "hidden"}>Flip all</button><button class="fcx-btn" data-act="done" ${left ? "hidden" : ""}>Done</button></div>`;
  };
  const flip = slot => {
    const card = slot.querySelector(".fc"); if (!card.classList.contains("fc-down")) return;
    card.classList.remove("fc-down"); left--;
    if (/epic|legendary/.test(card.className)) window.f4gBurstFrom?.(card, card.classList.contains("fc-legendary") ? 60 : 28);
    ov.querySelector(".fcx-tip").textContent = left ? "Tap each card to flip it" : `Added to your binder · +${COINS_PER_PACK} coins`;
    ov.querySelector('[data-act="done"]').hidden = left > 0;
    ov.querySelector('[data-act="flipall"]').hidden = left === 0;
  };
  ov.addEventListener("click", e => {
    const t = e.target.closest("[data-act]"); if (!t) return;
    if (t.dataset.act === "tear") { t.classList.add("tearing"); setTimeout(() => { step = "cards"; draw(); }, 650); }
    if (t.dataset.act === "flip") flip(t);
    if (t.dataset.act === "flipall") ov.querySelectorAll(".fcx-slot").forEach((s, i) => setTimeout(() => flip(s), i * 160));
    if (t.dataset.act === "done") { ov.remove(); render(); }
  });
  draw(); document.body.appendChild(ov);
}

/* ------------------------------------------------------------------ EVENTS */
document.addEventListener("click", e => {
  const t = e.target.closest("[data-act]"); if (!t || t.closest("#fcxReveal")) return;
  const a = t.dataset.act;
  if (a === "view") { S.view = t.dataset.v; (S.view === "market" || S.view === "mine") ? loadMarket().then(render) : render(); }
  else if (a === "open") startOpen();
  else if (a === "card" || a === "card-view") cardModal(t.dataset.id);
  else if (a === "closemodal") closeModal();
  else if (a === "sell") sellDupes(t.dataset.id);
  else if (a === "list") listCard(t.dataset.id, $("fcxPrice")?.value);
  else if (a === "buy") buyListing(t.dataset.id);
  else if (a === "cancel") cancelListing(t.dataset.id);
  else if (a === "claimset") claimSet(t.dataset.s);
  else if (a === "refresh") loadMarket().then(render);
});
document.addEventListener("input", e => {
  if (e.target.id === "fcxQ") { S.filter.q = e.target.value; rerenderBody(); e.target.focus(); }
});
document.addEventListener("change", e => {
  if (e.target.id === "fcxSet") { S.filter.set = e.target.value; rerenderBody(); }
  if (e.target.id === "fcxRar") { S.filter.rarity = e.target.value; rerenderBody(); }
});
function rerenderBody() { // keep the search box focused while typing
  const q = $("fcxQ"), pos = q?.selectionStart; render();
  const nq = $("fcxQ"); if (nq && q) { nq.focus(); nq.setSelectionRange(pos, pos); }
}

/* ------------------------------------------------------------------ BOOT */
async function open() {
  const root = $("cardsContent"); if (!root) return;
  if (!auth.currentUser) { root.innerHTML = '<p class="fcx-empty">Sign in to open packs.</p>'; return; }
  S.uid = auth.currentUser.uid;
  root.innerHTML = '<p class="fcx-empty">Shuffling the deck…</p>';
  try { await loadAll(); await claimSales(); await loadMarket(); render(); }
  catch (e) { console.error(e); root.innerHTML = '<p class="fcx-empty">Cards could not load. Check your connection and try again.</p>'; }
}
const prevShowTab = window.showTab;
window.showTab = function (tab) {
  if (typeof prevShowTab === "function") prevShowTab.apply(this, arguments);
  if (tab === "cards") open();
};
onAuthStateChanged(auth, u => { if (!u) { S.uid = null; S.w = null; } });
window.f4gCards = { CARDS, SETS };
