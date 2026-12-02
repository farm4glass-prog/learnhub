// =========================================================================
// FARM4GLASS — Badge tooltips + Farm Closet (illustrated characters)
// Loads after script.js (like advisor.js). No edits to script.js needed.
//   - Your character is the animal for your current level, drawn in SVG.
//   - Items are bought with XP to spend (total XP earned minus XP spent).
//     Level and leaderboard rank use total XP earned, so spending never
//     drops you down a level.
//   - Purchases save to Firestore at users/{uid}/closet/state (needs the
//     rule in firestore.rules), with localStorage as a backup.
// =========================================================================
import { getApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

const app = getApp();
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

// ---------- art ----------
const S = 'stroke="#1d2a3a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const INK = "#1d2a3a";
const eye = (x, y, r = 7) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${x + r * .3}" cy="${y - r * .38}" r="${r * .36}" fill="#fff"/>`;
const blush = (x, y, r = 9) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ff8fa5" opacity=".55"/>`;

// Each animal: art + anchor points [x, y, scale] for hat / eyes / neck.
const ANIMALS = {
  chick: {
    hat: [100, 64, .9], eyes: [100, 86, 1], neck: [100, 150, .95],
    art: `
      <g stroke="#ff9f1c" stroke-width="5" stroke-linecap="round"><path d="M82 168v16M82 184l-9 5M82 184l9 5M118 168v16M118 184l-9 5M118 184l9 5"/></g>
      <ellipse cx="42" cy="122" rx="14" ry="26" fill="#f5b800" ${S} transform="rotate(18 42 122)"/>
      <ellipse cx="158" cy="122" rx="14" ry="26" fill="#f5b800" ${S} transform="rotate(-18 158 122)"/>
      <circle cx="100" cy="108" r="62" fill="#ffd23f" ${S}/>
      <ellipse cx="100" cy="134" rx="36" ry="26" fill="#ffe98a"/>
      <path d="M92 48Q90 34 98 40Q100 30 106 40Q114 36 108 48" fill="#ffd23f" ${S}/>
      ${blush(66, 102)}${blush(134, 102)}${eye(80, 86)}${eye(120, 86)}
      <path d="M90 98Q100 92 110 98Q108 112 100 114Q92 112 90 98Z" fill="#ff9f1c" ${S}/>`
  },
  duck: {
    hat: [100, 46, .85], eyes: [100, 76, .8], neck: [100, 124, .9],
    art: `
      <path d="M66 188q11-16 24 0zM110 188q11-16 24 0z" fill="#ff9f1c" ${S}/>
      <ellipse cx="100" cy="140" rx="54" ry="44" fill="#ffe066" ${S}/>
      <ellipse cx="50" cy="142" rx="12" ry="24" fill="#f5c400" ${S} transform="rotate(16 50 142)"/>
      <ellipse cx="150" cy="142" rx="12" ry="24" fill="#f5c400" ${S} transform="rotate(-16 150 142)"/>
      <circle cx="100" cy="82" r="46" fill="#ffe066" ${S}/>
      <path d="M96 38Q94 24 102 30Q108 26 106 38" fill="#ffe066" ${S}/>
      ${blush(66, 92)}${blush(134, 92)}${eye(84, 76)}${eye(116, 76)}
      <ellipse cx="100" cy="98" rx="24" ry="11" fill="#ff9f1c" ${S}/>
      <circle cx="93" cy="97" r="1.8" fill="#a85a00"/><circle cx="107" cy="97" r="1.8" fill="#a85a00"/>`
  },
  sheep: {
    hat: [100, 62, .95], eyes: [100, 98, .7], neck: [100, 152, 1],
    art: `
      <ellipse cx="56" cy="104" rx="14" ry="8" fill="#5b5b6a" ${S} transform="rotate(28 56 104)"/>
      <ellipse cx="144" cy="104" rx="14" ry="8" fill="#5b5b6a" ${S} transform="rotate(-28 144 104)"/>
      <g ${S} fill="#fbfbf6"><circle cx="100" cy="124" r="56"/><circle cx="54" cy="100" r="30"/><circle cx="146" cy="100" r="30"/><circle cx="66" cy="60" r="28"/><circle cx="134" cy="60" r="28"/><circle cx="100" cy="50" r="30"/><circle cx="60" cy="140" r="26"/><circle cx="140" cy="140" r="26"/></g>
      <g fill="#fbfbf6"><circle cx="100" cy="124" r="55"/><circle cx="54" cy="100" r="29"/><circle cx="146" cy="100" r="29"/><circle cx="66" cy="60" r="27"/><circle cx="134" cy="60" r="27"/><circle cx="100" cy="50" r="29"/><circle cx="60" cy="140" r="25"/><circle cx="140" cy="140" r="25"/></g>
      <ellipse cx="100" cy="106" rx="31" ry="38" fill="#5b5b6a" ${S}/>
      <circle cx="86" cy="98" r="8" fill="#fff"/><circle cx="87" cy="99" r="4.5" fill="${INK}"/>
      <circle cx="114" cy="98" r="8" fill="#fff"/><circle cx="113" cy="99" r="4.5" fill="${INK}"/>
      <ellipse cx="100" cy="124" rx="10" ry="7" fill="#ffb3c1" ${S}/>
      <path d="M94 134Q100 139 106 134" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`
  },
  pig: {
    hat: [100, 62, 1.05], eyes: [100, 86, 1.2], neck: [100, 152, 1.1],
    art: `
      <ellipse cx="100" cy="198" rx="70" ry="40" fill="#ffa9bc" ${S}/>
      <path d="M52 62L40 30L76 48Z" fill="#ff8fa5" ${S}/><path d="M148 62L160 30L124 48Z" fill="#ff8fa5" ${S}/>
      <circle cx="100" cy="98" r="58" fill="#ffb3c1" ${S}/>
      ${blush(58, 106, 10)}${blush(142, 106, 10)}
      <ellipse cx="100" cy="116" rx="27" ry="20" fill="#ff8fa5" ${S}/>
      <ellipse cx="90" cy="116" rx="4" ry="7" fill="#c9456a"/><ellipse cx="110" cy="116" rx="4" ry="7" fill="#c9456a"/>
      ${eye(76, 86, 8)}${eye(124, 86, 8)}`
  },
  bee: {
    hat: [100, 46, .85], eyes: [100, 78, .7], neck: [100, 120, .8],
    art: `
      <ellipse cx="60" cy="74" rx="22" ry="36" fill="#d7f0ff" fill-opacity=".85" ${S} transform="rotate(-28 60 74)"/>
      <ellipse cx="140" cy="74" rx="22" ry="36" fill="#d7f0ff" fill-opacity=".85" ${S} transform="rotate(28 140 74)"/>
      <path d="M96 176L100 194L104 176Z" fill="${INK}"/>
      <ellipse cx="100" cy="138" rx="46" ry="42" fill="#ffd23f"/>
      <clipPath id="beeC"><ellipse cx="100" cy="138" rx="46" ry="42"/></clipPath>
      <g clip-path="url(#beeC)"><rect x="40" y="124" width="120" height="14" fill="${INK}"/><rect x="40" y="152" width="120" height="14" fill="${INK}"/></g>
      <ellipse cx="100" cy="138" rx="46" ry="42" fill="none" ${S}/>
      <path d="M86 48Q78 26 66 24M114 48Q122 26 134 24" fill="none" ${S}/>
      <circle cx="66" cy="24" r="5" fill="${INK}"/><circle cx="134" cy="24" r="5" fill="${INK}"/>
      <circle cx="100" cy="82" r="40" fill="#ffd23f" ${S}/>
      ${blush(72, 92, 8)}${blush(128, 92, 8)}${eye(86, 78)}${eye(114, 78)}
      <path d="M90 96Q100 106 110 96" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`
  },
  cow: {
    hat: [100, 52, .85], eyes: [100, 96, 1], neck: [100, 152, 1.05],
    art: `
      <ellipse cx="100" cy="198" rx="72" ry="40" fill="#fff" ${S}/>
      <ellipse cx="42" cy="84" rx="20" ry="11" fill="#fff" ${S} transform="rotate(-22 42 84)"/><ellipse cx="44" cy="85" rx="11" ry="5" fill="#ffb7c5" transform="rotate(-22 44 85)"/>
      <ellipse cx="158" cy="84" rx="20" ry="11" fill="#fff" ${S} transform="rotate(22 158 84)"/><ellipse cx="156" cy="85" rx="11" ry="5" fill="#ffb7c5" transform="rotate(22 156 85)"/>
      <path d="M70 52Q58 30 72 26Q74 40 82 48Z" fill="#f3e2b3" ${S}/><path d="M130 52Q142 30 128 26Q126 40 118 48Z" fill="#f3e2b3" ${S}/>
      <ellipse cx="100" cy="94" rx="52" ry="56" fill="#fff" ${S}/>
      <path d="M62 72Q70 46 92 56Q96 80 76 90Q58 92 62 72Z" fill="${INK}"/>
      <ellipse cx="100" cy="128" rx="34" ry="24" fill="#ffb7c5" ${S}/>
      <ellipse cx="90" cy="128" rx="3.5" ry="5.5" fill="#d9657f"/><ellipse cx="110" cy="128" rx="3.5" ry="5.5" fill="#d9657f"/>
      ${blush(62, 112, 8)}${blush(138, 112, 8)}${eye(80, 96)}${eye(120, 96)}`
  },
  goat: {
    hat: [100, 50, .85], eyes: [100, 92, 1], neck: [100, 150, .95],
    art: `
      <ellipse cx="100" cy="198" rx="66" ry="40" fill="#f2ede2" ${S}/>
      <ellipse cx="46" cy="92" rx="22" ry="9" fill="#e6dfce" ${S} transform="rotate(14 46 92)"/>
      <ellipse cx="154" cy="92" rx="22" ry="9" fill="#e6dfce" ${S} transform="rotate(-14 154 92)"/>
      <path d="M78 56Q66 22 92 16Q80 30 90 54Z" fill="#c8bda4" ${S}/><path d="M122 56Q134 22 108 16Q120 30 110 54Z" fill="#c8bda4" ${S}/>
      <path d="M92 140Q100 178 108 140Z" fill="#e6dfce" ${S}/>
      <ellipse cx="100" cy="100" rx="42" ry="52" fill="#f2ede2" ${S}/>
      <ellipse cx="100" cy="128" rx="22" ry="17" fill="#d9d2c0" ${S}/>
      <circle cx="93" cy="127" r="2.4" fill="${INK}"/><circle cx="107" cy="127" r="2.4" fill="${INK}"/>
      <path d="M94 138Q100 142 106 138" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>
      <ellipse cx="80" cy="92" rx="9" ry="8" fill="#ffd966" ${S}/><rect x="75" y="90" width="10" height="4.5" rx="2.2" fill="${INK}"/>
      <ellipse cx="120" cy="92" rx="9" ry="8" fill="#ffd966" ${S}/><rect x="115" y="90" width="10" height="4.5" rx="2.2" fill="${INK}"/>
      ${blush(64, 112, 7)}${blush(136, 112, 7)}`
  }
};
const ANIMAL_KEYS = [["duck", "duck"], ["chick", "chick"], ["sheep", "sheep"], ["pig", "pig"], ["bee", "bee"], ["cow", "cow"], ["goat", "goat"]];
const animalKey = () => {
  const n = (document.querySelector("#acName")?.textContent || "").toLowerCase();
  return (ANIMAL_KEYS.find(([k]) => n.includes(k)) || [0, "goat"])[1];
};

// ---------- shop items ----------
// Hats are drawn with their base on y=0 (up is negative); faces centered on
// the eyes (lenses at x = +/-20); neck pieces start at the neck line.
const SLOTS = { hat: "Hats", face: "Faces", neck: "Neckwear", pal: "Pals", scene: "Scenes" };
const THUMB_VB = { hat: "-60 -84 120 100", face: "-56 -26 112 64", neck: "-48 -22 96 76", pal: "-30 -30 60 60", scene: "0 0 200 200" };
const OUT = 'stroke="#0a1a2b" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';

const ITEMS = [
  // hats
  { id: "cap", slot: "hat", n: "Ball Cap", p: 40, art: `<path d="M-34 0C-34-36 34-36 34 0Z" fill="#167db5" ${OUT}/><path d="M6-2Q44-8 56 4Q30 8 6 4Z" fill="#0f5f8c" ${OUT}/><circle cx="0" cy="-27" r="4" fill="#0f5f8c" ${OUT}/>` },
  { id: "straw", slot: "hat", n: "Straw Hat", p: 50, art: `<ellipse cx="0" cy="0" rx="50" ry="9" fill="#f3d98c" ${OUT}/><path d="M-28-2C-28-36 28-36 28-2Z" fill="#ecc96a" ${OUT}/><path d="M-28-8Q0-2 28-8L28-2Q0 4-28-2Z" fill="#e0453a" ${OUT}/>` },
  { id: "party", slot: "hat", n: "Party Hat", p: 60, art: `<path d="M-26 0L0-62L26 0Z" fill="#ff6fa5" ${OUT}/><path d="M-18-22H18M-10-42H10" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="0" cy="-64" r="7" fill="#ffd23f" ${OUT}/>` },
  { id: "tophat", slot: "hat", n: "Top Hat", p: 90, art: `<rect x="-26" y="-50" width="52" height="46" rx="4" fill="#26364a" ${OUT}/><rect x="-26" y="-18" width="52" height="10" fill="#e0453a" stroke="#0a1a2b" stroke-width="2"/><rect x="-42" y="-6" width="84" height="10" rx="4" fill="#1d2a3a" ${OUT}/>` },
  { id: "cowboy", slot: "hat", n: "Cowboy Hat", p: 120, art: `<path d="M-52-6Q-30 10 0 6Q30 10 52-6Q46-16 36-10Q24-4 0-4Q-24-4-36-10Q-46-16-52-6Z" fill="#a8672f" ${OUT}/><path d="M-24-4C-26-30-10-36 0-30C10-36 26-30 24-4Z" fill="#b87738" ${OUT}/><rect x="-24" y="-12" width="48" height="7" fill="#5b3217"/>` },
  { id: "grad", slot: "hat", n: "Grad Cap", p: 150, art: `<path d="M-26-6L-26 8Q0 18 26 8L26-6Z" fill="#26364a" ${OUT}/><path d="M-52-14L0-34L52-14L0 6Z" fill="#1d2a3a" ${OUT}/><path d="M0-14L36-8L36 10" fill="none" stroke="#ffc83d" stroke-width="3"/><circle cx="36" cy="12" r="4" fill="#ffc83d"/>` },
  { id: "wizard", slot: "hat", n: "Wizard Hat", p: 220, art: `<ellipse cx="0" cy="2" rx="48" ry="9" fill="#5a30b3" ${OUT}/><path d="M-36 0L-4-72Q4-80 10-66L36 0Q0 10-36 0Z" fill="#6d3fd2" ${OUT}/><circle cx="-4" cy="-32" r="4" fill="#ffd23f"/><circle cx="12" cy="-16" r="3" fill="#ffd23f"/><circle cx="-14" cy="-12" r="2.5" fill="#fff3b0"/>` },
  { id: "crown", slot: "hat", n: "Golden Crown", p: 400, art: `<path d="M-32 0L-38-34L-18-16L0-40L18-16L38-34L32 0Z" fill="#ffc83d" ${OUT}/><circle cx="0" cy="-10" r="5" fill="#e0453a" stroke="#0a1a2b" stroke-width="2"/><circle cx="-18" cy="-7" r="3.5" fill="#38bdf8" stroke="#0a1a2b" stroke-width="2"/><circle cx="18" cy="-7" r="3.5" fill="#38bdf8" stroke="#0a1a2b" stroke-width="2"/>` },
  // faces
  { id: "glasses", slot: "face", n: "Study Glasses", p: 50, art: `<circle cx="-20" cy="0" r="15" fill="rgba(255,255,255,.28)" stroke="#1d2a3a" stroke-width="3.5"/><circle cx="20" cy="0" r="15" fill="rgba(255,255,255,.28)" stroke="#1d2a3a" stroke-width="3.5"/><path d="M-6-2Q0-6 6-2M-35-2L-46-6M35-2L46-6" fill="none" stroke="#1d2a3a" stroke-width="3.5" stroke-linecap="round"/>` },
  { id: "shades", slot: "face", n: "Cool Shades", p: 90, art: `<path d="M-37-9H-3V5Q-3 16-20 16Q-37 16-37 5Z" fill="#111827" ${OUT}/><path d="M3-9H37V5Q37 16 20 16Q3 16 3 5Z" fill="#111827" ${OUT}/><path d="M-3-6H3M-37-6L-46-9M37-6L46-9" stroke="#0a1a2b" stroke-width="3.5" stroke-linecap="round"/><path d="M-31-2L-22-2M9-2L18-2" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".55"/>` },
  { id: "hearts", slot: "face", n: "Heart Glasses", p: 100, art: `<g ${OUT} fill="#ff4d79"><path d="M-20 13C-42-1-37-17-27-17C-23-17-20-14-20-11C-20-14-17-17-13-17C-3-17 2-1-20 13Z"/><path transform="translate(40 0)" d="M-20 13C-42-1-37-17-27-17C-23-17-20-14-20-11C-20-14-17-17-13-17C-3-17 2-1-20 13Z"/></g><path d="M-3-6H3" stroke="#0a1a2b" stroke-width="3.5" stroke-linecap="round"/>` },
  { id: "monocle", slot: "face", n: "Fancy Monocle", p: 130, art: `<circle cx="20" cy="0" r="17" fill="rgba(255,255,255,.28)" stroke="#e0a800" stroke-width="4"/><path d="M36 8Q46 22 40 36" fill="none" stroke="#e0a800" stroke-width="2.5" stroke-linecap="round"/>` },
  // neckwear
  { id: "bandana", slot: "neck", n: "Bandana", p: 55, art: `<path d="M-38-6Q0 8 38-6L2 40Q0 44-2 40Z" fill="#e0453a" ${OUT}/><g fill="#fff"><circle cx="-16" cy="4" r="2.5"/><circle cx="14" cy="4" r="2.5"/><circle cx="0" cy="16" r="2.5"/><circle cx="0" cy="30" r="2.5"/></g>` },
  { id: "bowtie", slot: "neck", n: "Bow Tie", p: 60, art: `<g transform="translate(0 8)"><path d="M0 0L-24-14L-24 14Z" fill="#7c3aed" ${OUT}/><path d="M0 0L24-14L24 14Z" fill="#7c3aed" ${OUT}/><rect x="-6" y="-8" width="12" height="16" rx="4" fill="#5b21b6" ${OUT}/></g>` },
  { id: "scarf", slot: "neck", n: "Cozy Scarf", p: 70, art: `<path d="M14 12L30 12L36 46L18 46Z" fill="#c93a30" ${OUT}/><path d="M-38-6Q0 12 38-6L40 8Q0 26-40 8Z" fill="#e0453a" ${OUT}/><path d="M-30 4Q0 20 30 4" fill="none" stroke="#fff" stroke-width="3" opacity=".7"/>` },
  { id: "medal", slot: "neck", n: "Gold Medal", p: 250, art: `<path d="M-14-10L0 12L14-10L22-10L0 24L-22-10Z" fill="#167db5" ${OUT}/><circle cx="0" cy="32" r="14" fill="#ffc83d" ${OUT}/><circle cx="0" cy="32" r="7" fill="#fff3b0"/>` },
  { id: "chain", slot: "neck", n: "Gold Chain", p: 300, art: `<path d="M-34-4Q0 30 34-4" fill="none" stroke="#0a1a2b" stroke-width="9" stroke-linecap="round"/><path d="M-34-4Q0 30 34-4" fill="none" stroke="#ffc83d" stroke-width="5" stroke-linecap="round"/><circle cx="0" cy="26" r="10" fill="#ffc83d" ${OUT}/><path d="M-4 26h8M0 22v8" stroke="#0a1a2b" stroke-width="2.5"/>` },
  // pals
  { id: "ladybug", slot: "pal", n: "Ladybug", p: 80, art: `<ellipse cx="3" cy="2" rx="16" ry="13" fill="#e0453a" ${OUT}/><circle cx="-12" cy="-6" r="8" fill="#1d2a3a"/><path d="M4-10V14" stroke="#0a1a2b" stroke-width="2.5"/><g fill="#1d2a3a"><circle cx="-1" cy="4" r="2.8"/><circle cx="11" cy="0" r="2.8"/><circle cx="10" cy="9" r="2.8"/></g><path d="M-16-12L-20-18M-12-14L-12-20" stroke="#0a1a2b" stroke-width="2" stroke-linecap="round"/>` },
  { id: "butterfly", slot: "pal", n: "Butterfly", p: 120, art: `<g ${OUT}><ellipse cx="-13" cy="-7" rx="13" ry="10" fill="#a78bfa" transform="rotate(-20 -13 -7)"/><ellipse cx="13" cy="-7" rx="13" ry="10" fill="#a78bfa" transform="rotate(20 13 -7)"/><ellipse cx="-10" cy="9" rx="9" ry="7" fill="#c4b5fd" transform="rotate(20 -10 9)"/><ellipse cx="10" cy="9" rx="9" ry="7" fill="#c4b5fd" transform="rotate(-20 10 9)"/></g><rect x="-2.5" y="-12" width="5" height="26" rx="2.5" fill="#1d2a3a"/><path d="M0-12Q-6-24-10-26M0-12Q6-24 10-26" fill="none" stroke="#1d2a3a" stroke-width="2" stroke-linecap="round"/>` },
  { id: "minichick", slot: "pal", n: "Baby Chick", p: 160, art: `<path d="M-6 15v7M6 15v7" stroke="#ff9f1c" stroke-width="3" stroke-linecap="round"/><circle cx="0" cy="0" r="17" fill="#ffd23f" ${OUT}/><circle cx="-6" cy="-3" r="2.6" fill="#0a1a2b"/><circle cx="6" cy="-3" r="2.6" fill="#0a1a2b"/><path d="M-3 4L3 4L0 10Z" fill="#ff9f1c" stroke="#0a1a2b" stroke-width="1.5" stroke-linejoin="round"/>` },
  // scenes (full 200x200 backgrounds)
  { id: "sun", slot: "scene", n: "Sunny Meadow", p: 100, art: `<rect width="200" height="200" fill="#bfe6ff"/><circle cx="158" cy="40" r="17" fill="#ffd23f"/><ellipse cx="46" cy="40" rx="24" ry="9" fill="#fff"/><ellipse cx="62" cy="34" rx="16" ry="8" fill="#fff"/><path d="M0 148Q50 112 110 142T200 130V200H0Z" fill="#7bcf6a"/><path d="M0 172Q60 142 120 166T200 158V200H0Z" fill="#5fb852"/><circle cx="30" cy="178" r="4" fill="#ff6fa5"/><circle cx="170" cy="174" r="4" fill="#ffd23f"/><circle cx="150" cy="188" r="4" fill="#ff6fa5"/>` },
  { id: "sunset", slot: "scene", n: "Golden Sunset", p: 120, art: `<rect width="200" height="70" fill="#ff8a7a"/><rect y="70" width="200" height="55" fill="#ffb37a"/><rect y="125" width="200" height="75" fill="#ffd59a"/><circle cx="100" cy="128" r="36" fill="#fff1a8"/><path d="M0 150Q60 126 110 148T200 140V200H0Z" fill="#6b4f8a"/>` },
  { id: "rain", slot: "scene", n: "Rainbow Sky", p: 150, art: `<rect width="200" height="200" fill="#cfeeff"/><g fill="none" stroke-width="10"><path d="M-10 150A110 110 0 0 1 210 150" stroke="#ff6b6b"/><path d="M0 150A100 100 0 0 1 200 150" stroke="#ffa94d"/><path d="M10 150A90 90 0 0 1 190 150" stroke="#ffe066"/><path d="M20 150A80 80 0 0 1 180 150" stroke="#69db7c"/><path d="M30 150A70 70 0 0 1 170 150" stroke="#4dabf7"/></g><ellipse cx="14" cy="150" rx="28" ry="12" fill="#fff"/><ellipse cx="188" cy="150" rx="28" ry="12" fill="#fff"/><rect y="156" width="200" height="44" fill="#7bcf6a"/>` },
  { id: "barn", slot: "scene", n: "Barnyard", p: 200, art: `<rect width="200" height="200" fill="#cfeeff"/><circle cx="30" cy="36" r="14" fill="#ffd23f"/><rect y="150" width="200" height="50" fill="#8fd16a"/><rect x="112" y="92" width="80" height="62" fill="#c93a30" stroke="#1d2a3a" stroke-width="3"/><path d="M104 96L152 58L200 96Z" fill="#7a2a22" stroke="#1d2a3a" stroke-width="3" stroke-linejoin="round"/><rect x="136" y="118" width="32" height="36" fill="#fff" stroke="#1d2a3a" stroke-width="3"/><path d="M136 118L168 154M168 118L136 154" stroke="#c93a30" stroke-width="3"/><path d="M0 164H112M0 180H112" stroke="#fff" stroke-width="5"/>` },
  { id: "stars", slot: "scene", n: "Starry Night", p: 250, art: `<rect width="200" height="200" fill="#14214a"/><g fill="#fff"><circle cx="30" cy="30" r="2"/><circle cx="70" cy="18" r="1.6"/><circle cx="110" cy="40" r="2"/><circle cx="52" cy="66" r="1.5"/><circle cx="180" cy="80" r="2"/><circle cx="20" cy="100" r="1.6"/><circle cx="130" cy="14" r="1.5"/></g><circle cx="152" cy="42" r="18" fill="#fff3b0"/><circle cx="160" cy="37" r="16" fill="#14214a"/><path d="M0 158Q60 136 120 156T200 148V200H0Z" fill="#1f2f5e"/>` }
];
const itemById = (id) => ITEMS.find((i) => i.id === id);
const rarity = (p) => p >= 250 ? ["Legendary", "#d97706"] : p >= 150 ? ["Epic", "#7c3aed"] : p >= 70 ? ["Rare", "#167db5"] : ["Common", "#64748b"];

function avatarSVG(view) {
  const A = ANIMALS[animalKey()];
  const at = (slot, anchor) => {
    const it = view[slot] && itemById(view[slot]);
    return it ? `<g transform="translate(${anchor[0]} ${anchor[1]}) scale(${anchor[2]})">${it.art}</g>` : "";
  };
  const scene = view.scene && itemById(view.scene);
  const pal = view.pal && itemById(view.pal);
  return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Your farm character">
    ${scene ? scene.art : `<rect width="200" height="200" fill="#e6f3ff"/>`}
    ${pal ? `<g transform="translate(34 156)"><g class="bob">${pal.art}</g></g>` : ""}
    ${A.art}
    ${at("neck", A.neck)}${at("face", A.eyes)}${at("hat", A.hat)}
  </svg>`;
}

// ---------- helpers ----------
const $ = (s) => document.querySelector(s);
// #acXP is set directly by script.js (the stat cards count up, so they lag)
const totalXP = () => parseInt(($("#acXP")?.textContent || "0").replace(/[^\d]/g, ""), 10) || 0;

// ---------- state ----------
const blank = () => ({ owned: [], equipped: {}, spent: 0 });
let state = blank(), tryOn = {}, uid = null, loaded = false, tabSel = "hat", saveFailed = false;

const localKey = () => `f4g_closet_${uid}`;
function clean(s) {
  const out = blank();
  if (s && typeof s === "object") {
    out.owned = (s.owned || []).filter((id) => itemById(id));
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

// ---------- mini avatar on the dashboard ----------
function mountMini() {
  const host = $("#dashAnimalCard .ac-left");
  if (!host) return;
  host.querySelector(":scope > .f4g-avatar")?.remove();
  host.insertAdjacentHTML("afterbegin", `<div class="f4g-avatar sm">${avatarSVG(state.equipped)}</div>`);
}

// ---------- closet tab ----------
function toast(msg) {
  const t = document.createElement("div");
  t.className = "fc-toast"; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2000);
}
function thumb(it) {
  return `<svg viewBox="${THUMB_VB[it.slot]}" xmlns="http://www.w3.org/2000/svg">${it.art}</svg>`;
}
function renderCloset() {
  const root = $("#closetContent");
  if (!root) return;
  const sub = $("#closet .page-sub");
  if (sub) sub.textContent = "Spend your XP on gear for your farm character. Try anything on before you buy it.";
  if (!loaded) { root.innerHTML = `<div class="admin-empty-state">Loading your closet...</div>`; return; }

  const view = { ...state.equipped, ...tryOn };
  const trying = Object.values(tryOn).map(itemById).filter(Boolean);
  const bal = balance();
  const items = ITEMS.filter((i) => i.slot === tabSel);

  const tryHtml = trying.length ? `
    <div class="fc-trying">
      <div class="fc-trying-title">Trying on</div>
      ${trying.map((it) => `
        <div class="fc-trying-row"><span>${it.n}</span>
          ${state.owned.includes(it.id)
            ? `<button class="fc-mini" data-act="wear" data-id="${it.id}">Wear it</button>`
            : `<button class="fc-mini buy" data-act="buy" data-id="${it.id}" ${bal < it.p ? "disabled" : ""}>Buy · ${it.p} XP</button>`}
        </div>`).join("")}
      <button class="fc-link" data-act="clear">Stop trying on</button>
    </div>` : "";

  root.innerHTML = `
    <div class="fc-top">
      <div class="fc-panel fc-stage">
        <div class="f4g-avatar big">${avatarSVG(view)}</div>
        <div class="fc-coins">${bal.toLocaleString()} <small>XP to spend</small></div>
        <div class="fc-sub">${totalXP().toLocaleString()} XP earned · ${state.spent.toLocaleString()} XP spent</div>
        <p class="fc-note">Buying an item spends XP from this balance. Your level and leaderboard rank use total XP earned, so spending never drops you down a level.</p>
        ${saveFailed ? `<p class="fc-saved">Couldn't sync to your account — saved on this device for now.</p>` : ""}
        ${tryHtml}
      </div>
      <div class="fc-panel">
        <div class="fc-tabs">${Object.entries(SLOTS).map(([k, v]) =>
          `<button class="fc-tab${k === tabSel ? " on" : ""}" data-tab="${k}">${v}</button>`).join("")}</div>
        <div class="fc-grid">${items.map((it) => {
          const own = state.owned.includes(it.id), on = state.equipped[it.slot] === it.id, tr = tryOn[it.slot] === it.id;
          const [rName, rColor] = rarity(it.p);
          const action = own
            ? `<button class="fc-btn ${on ? "worn" : ""}" data-act="${on ? "off" : "wear"}" data-id="${it.id}">${on ? "Take off" : "Wear"}</button>`
            : `<button class="fc-btn buy" data-act="buy" data-id="${it.id}" ${bal < it.p ? "disabled" : ""}>${bal < it.p ? `Need ${it.p - bal} more XP` : `Buy · ${it.p} XP`}</button>`;
          return `<div class="fc-item${on ? " eq" : ""}${tr ? " try" : ""}" style="--rc:${rColor}">
            <span class="fc-rar" style="background:${rColor}">${own ? (on ? "Wearing" : "Owned") : rName}</span>
            <div class="fc-thumb">${thumb(it)}</div>
            <div class="nm">${it.n}</div>
            ${action}
            ${own ? "" : `<button class="fc-link" data-act="try" data-id="${it.id}">${tr ? "Stop trying" : "Try on"}</button>`}
          </div>`;
        }).join("")}</div>
      </div>
    </div>`;
}

function act(a, id) {
  const it = id && itemById(id);
  if (a === "clear") { tryOn = {}; return renderCloset(); }
  if (!it) return;
  if (a === "try") { tryOn[it.slot] === it.id ? delete tryOn[it.slot] : (tryOn[it.slot] = it.id); return renderCloset(); }
  if (a === "buy") {
    if (state.owned.includes(it.id)) return;
    if (balance() < it.p) return toast(`You need ${it.p - balance()} more XP`);
    state.owned.push(it.id); state.spent += it.p; state.equipped[it.slot] = it.id;
    delete tryOn[it.slot];
    toast(`${it.n} is yours! −${it.p} XP`);
  } else if (a === "wear") { state.equipped[it.slot] = it.id; delete tryOn[it.slot]; }
  else if (a === "off") { delete state.equipped[it.slot]; }
  renderCloset(); mountMini(); persist();
}
document.addEventListener("click", (e) => {
  const tab = e.target.closest?.("#closetContent [data-tab]");
  if (tab) { tabSel = tab.dataset.tab; return renderCloset(); }
  const b = e.target.closest?.("#closetContent [data-act]");
  if (b && !b.disabled) act(b.dataset.act, b.dataset.id);
});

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
    if (tab !== "closet") tryOn = {};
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
  loaded = false; state = blank(); tryOn = {};
  if (uid) loadState();
});
