/* Farm4Glass demo mode. Deliberately reads NOTHING from Firestore and holds no
   locked content: locked cards are titles only. */
const LESSONS = ["Communications", "Customer Relations", "Economics", "Emotional Intelligence", "Channel Management", "Market Planning", "Pricing", "Promotion", "Selling"];
const CLUSTERS = ["Finance", "Hospitality and Tourism", "Business Management", "Entrepreneurship", "Business Administration Core", "Personal Financial Literacy"];
const ACTIVITIES = [
  ["Practice exams", "Timed exams at District, Association, and ICDC levels."],
  ["Unit quizzes", "Practice questions with answer explanations."],
  ["Krillion", "DECA trivia where rare answers score more."],
  ["Word Guess", "A daily DECA vocabulary puzzle."],
  ["Cluster Connections", "Group related business terms."],
  ["Hidden Terms", "Find DECA terms in a letter grid."],
  ["Buzz Words", "Build words from a set of letters."]
];

const card = (title, note) => `<button class="dm-card dm-locked" data-lock="${title}"><b>${title}</b><span>${note}</span><em>Locked</em></button>`;
document.getElementById("lessons").innerHTML = LESSONS.map(t => card(t, "Marketing video lesson")).join("");
document.getElementById("clusters").innerHTML = CLUSTERS.map(t => card(t, "Cluster exam course")).join("");
document.getElementById("activities").innerHTML = ACTIVITIES.map(a => card(...a)).join("");

const dialog = document.getElementById("lock");
let signup = () => { location.href = "./"; };   // used if Firebase can't load

document.addEventListener("click", e => {
  const locked = e.target.closest("[data-lock]");
  if (locked) {
    document.getElementById("lockTitle").textContent = `Unlock ${locked.dataset.lock}`;
    dialog.showModal();
  }
  if (e.target.closest("[data-signup]")) signup();
});

// Same project and persistence as script.js, so the sign-in carries over.
try {
  const V = "https://www.gstatic.com/firebasejs/12.17.0/";
  const { initializeApp } = await import(V + "firebase-app.js");
  const A = await import(V + "firebase-auth.js");
  const app = initializeApp({
    apiKey: "AIzaSyBbx0tdGbQBeUmWnTMHdipSLPrp6zo6n6c",
    authDomain: "farm4glass-142b7.firebaseapp.com",
    projectId: "farm4glass-142b7",
    appId: "1:1080688954531:web:334be5bdfae4d338e74316"
  });
  const auth = A.initializeAuth(app, {
    persistence: [A.browserLocalPersistence, A.browserSessionPersistence],
    popupRedirectResolver: A.browserPopupRedirectResolver
  });
  const provider = new A.GoogleAuthProvider();
  signup = async () => {
    if (auth.currentUser) { location.href = "./"; return; }
    try {
      await A.signInWithPopup(auth, provider);
      location.href = "./";   // script.js creates or loads the account there
    } catch (err) {
      if (err.code === "auth/popup-blocked") location.href = "./";
    }
  };
} catch (err) {
  console.error("Sign-in unavailable in demo:", err);
}
