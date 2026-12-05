/* Farm4Glass Games
   Seven DECA-themed daily puzzles. Self-contained: needs games-data.js (loaded first) and games.css.
   Mount with   Farm4GlassGames.mount(document.getElementById('games-root'))
   Progress and streaks are stored in localStorage (key f4g_games_v1).
   Each daily win/loss fires a DOM event so you can hook XP:
     document.addEventListener('f4g-game-complete', e => { e.detail = { game, win } })            */
(function () {
  'use strict';
  var D = window.F4G_GAME_DATA;
  if (!D) { console.error('Farm4Glass Games: load games-data.js before games.js'); return; }

  /* ---------------- helpers ---------------- */
  var LS = 'f4g_games_v1';
  var store = {
    get: function () { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } },
    set: function (o) { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) {} }
  };
  function today() { var d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }
  function h(tag, props) {
    var e = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, '');
      else if (v !== false && v != null) e.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) add(e, arguments[i]);
    return e;
  }
  function add(e, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(e, x); });
    else e.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }
  function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function msgBox() {
    var el = h('div', { class: 'fg-msg', role: 'status', 'aria-live': 'polite' }); var t;
    el.say = function (text, bad, keep) { el.textContent = text; el.className = 'fg-msg' + (bad ? ' bad' : ''); clearTimeout(t); if (!keep) t = setTimeout(function () { el.textContent = ''; }, 2200); };
    return el;
  }
  function typingTarget(e) { var t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); }

  /* ---------------- shell, hub, persistence ---------------- */
  var root, cleanup = null, practiceCount = {};

  var GAMES = [
    { id: 'wordle', mark: 'W', name: 'Word Guess', blurb: 'Find the hidden 5-letter business word in six guesses.', bank: D.wordle, run: wordle },
    { id: 'connections', mark: 'C', name: 'Cluster Connections', blurb: 'Sort 16 DECA and business terms into four hidden groups.', bank: D.connections, run: connections },
    { id: 'strands', mark: 'H', name: 'Hidden Terms', blurb: 'Trace the theme words through the letter grid. One word spans the whole board.', bank: D.strands, run: strands },
    { id: 'bee', mark: 'B', name: 'Buzz Words', blurb: 'Make words from seven letters. Every word needs the gold letter.', bank: D.bee, run: bee },
    { id: 'crossword', mark: 'X', name: 'The Crossword', blurb: 'A full-size crossword of marketing, finance and DECA terms.', bank: D.crossword, run: function (r, c) { return crossword(r, c, false); } },
    { id: 'mini', mark: 'M', name: 'Mini Crossword', blurb: 'A bite-sized 5x5 you can finish on a bus ride to conference.', bank: D.mini, run: function (r, c) { return crossword(r, c, true); } },
    { id: 'pips', mark: 'P', name: 'Budget Pips', blurb: 'Place every domino so each cluster budget hits its target.', bank: D.pips, run: pips }
  ];

  function stats(id) { var s = store.get(); return (s.stats && s.stats[id]) || { played: 0, won: 0, streak: 0, best: 0, last: 0 }; }
  function dailyRec(id) { var s = store.get(); return (s.daily && s.daily[id]) || null; }

  function mount(el) {
    if (!el) return;
    if (cleanup) { cleanup(); cleanup = null; }
    root = el; root.classList.add('fg-root');
    hub();
  }

  function hub() {
    if (cleanup) { cleanup(); cleanup = null; }
    clear(root);
    var day = today();
    root.appendChild(h('div', { class: 'fg-hubhead' }, h('h2', null, 'Games'), h('p', null, 'A new puzzle in every game each day, all built from DECA and business vocabulary. Win to build a streak.')));
    var grid = h('div', { class: 'fg-grid' });
    GAMES.forEach(function (g) {
      var rec = dailyRec(g.id), st = stats(g.id);
      var done = rec && rec.day === day && rec.result;
      var badge = done ? h('span', { class: 'fg-badge ' + rec.result }, rec.result === 'win' ? 'Solved today' : 'Missed today') : h('span', { class: 'fg-badge' }, rec && rec.day === day ? 'In progress' : 'Play today');
      grid.appendChild(h('button', { class: 'fg-card' + (done ? ' done' : ''), onclick: function () { open(g, 0); } },
        h('div', { style: 'display:flex;gap:10px;align-items:center' }, h('div', { class: 'fg-mark' }, g.mark), h('h3', null, g.name)),
        h('p', null, g.blurb),
        h('div', { class: 'fg-meta' }, badge, h('span', null, 'Streak ' + (st.streak || 0) + (st.best ? '  |  Best ' + st.best : '')))));
    });
    root.appendChild(grid);
  }

  function open(game, offset) {
    if (cleanup) { cleanup(); cleanup = null; }
    var day = today(), bank = game.bank, daily = day % bank.length;
    var practice = offset > 0, idx = (daily + offset) % bank.length;
    var rec = dailyRec(game.id), saved = (!practice && rec && rec.day === day) ? rec : null;
    var ctx = {
      day: day, idx: idx, data: bank[idx], practice: practice,
      saved: saved ? saved.state : null, result: saved ? saved.result : null,
      save: function (state) {
        if (practice) return;
        var s = store.get(); s.daily = s.daily || {};
        s.daily[game.id] = { day: day, idx: idx, state: state, result: ctx.result || null }; store.set(s);
      },
      finish: function (win) {
        if (practice || ctx.result) return;
        ctx.result = win ? 'win' : 'loss';
        var s = store.get(); s.daily = s.daily || {}; s.stats = s.stats || {};
        var rec2 = s.daily[game.id] || { day: day, idx: idx, state: null }; rec2.result = ctx.result; s.daily[game.id] = rec2;
        var st = s.stats[game.id] || { played: 0, won: 0, streak: 0, best: 0, last: 0 };
        st.played++;
        if (win) { st.won++; st.streak = (st.last === day - 1) ? st.streak + 1 : 1; st.last = day; st.best = Math.max(st.best, st.streak); }
        else st.streak = 0;
        s.stats[game.id] = st; store.set(s);
        try { document.dispatchEvent(new CustomEvent('f4g-game-complete', { detail: { game: game.id, win: !!win } })); } catch (e) {}
      }
    };
    clear(root);
    var stage = h('div', { class: 'fg-stage' });
    root.appendChild(h('div', { class: 'fg-bar' },
      h('button', { class: 'fg-btn ghost', onclick: hub }, 'All games'),
      h('h2', null, game.name),
      h('span', { class: 'fg-tag' }, practice ? 'Practice puzzle (not counted)' : 'Daily puzzle'),
      practice ? h('button', { class: 'fg-btn', onclick: function () { open(game, 0); } }, 'Back to daily') : null,
      h('button', { class: 'fg-btn', onclick: function () { practiceCount[game.id] = (practiceCount[game.id] || 0) % Math.max(1, bank.length - 1) + 1; open(game, practiceCount[game.id]); } }, 'Practice another')));
    root.appendChild(stage);
    var c = game.run(stage, ctx);
    cleanup = typeof c === 'function' ? c : null;
  }

  /* ---------------- 1. WORD GUESS (Wordle) ---------------- */
  function wordle(el, ctx) {
    var ans = String(ctx.data).toUpperCase();
    var st = ctx.saved || { guesses: [] }, cur = '';
    var msg = msgBox(), board = h('div', { class: 'fg-wb' }), kb = h('div', { class: 'fg-kb' }), end = h('div');
    el.appendChild(msg); el.appendChild(board); el.appendChild(kb); el.appendChild(end);
    function score(g) {
      var r = ['absent', 'absent', 'absent', 'absent', 'absent'], cnt = {}, i;
      for (i = 0; i < 5; i++) { if (g[i] === ans[i]) r[i] = 'correct'; else cnt[ans[i]] = (cnt[ans[i]] || 0) + 1; }
      for (i = 0; i < 5; i++) { if (r[i] === 'correct') continue; if (cnt[g[i]] > 0) { r[i] = 'present'; cnt[g[i]]--; } }
      return r;
    }
    function won() { return st.guesses.indexOf(ans) > -1; }
    function over() { return won() || st.guesses.length >= 6; }
    var rank = { absent: 1, present: 2, correct: 3 };
    function render() {
      clear(board);
      for (var i = 0; i < 6; i++) {
        var row = h('div', { class: 'fg-wr' });
        var g = st.guesses[i], sc = g ? score(g) : null;
        for (var j = 0; j < 5; j++) {
          var letter = g ? g[j] : (i === st.guesses.length ? (cur[j] || '') : '');
          row.appendChild(h('div', { class: 'fg-wt' + (g ? ' ' + sc[j] : (letter ? ' fill' : '')) }, letter));
        }
        board.appendChild(row);
      }
      var best = {};
      st.guesses.forEach(function (g) { score(g).forEach(function (s, k) { if (!best[g[k]] || rank[s] > rank[best[g[k]]]) best[g[k]] = s; }); });
      clear(kb);
      ['QWERTYUIOP', 'ASDFGHJKL', '+ZXCVBNM-'].forEach(function (r) {
        var rowEl = h('div', { class: 'fg-kr' });
        r.split('').forEach(function (k) {
          var label = k === '+' ? 'Enter' : k === '-' ? 'Del' : k;
          rowEl.appendChild(h('button', { class: 'fg-key' + (k === '+' || k === '-' ? ' wide' : '') + (best[k] ? ' ' + best[k] : ''), onclick: function () { press(k); } }, label));
        });
        kb.appendChild(rowEl);
      });
      clear(end);
      if (over()) {
        end.appendChild(h('div', { class: 'fg-endnote' }, won() ? 'Solved in ' + st.guesses.length + (st.guesses.length === 1 ? ' guess.' : ' guesses.') : 'The word was ' + ans + '. Try tomorrow\'s puzzle.'));
      }
    }
    function press(k) {
      if (over() || ctx.result) return;
      if (k === '-') { cur = cur.slice(0, -1); render(); return; }
      if (k === '+') {
        if (cur.length < 5) { msg.say('Not enough letters', true); shake(); return; }
        st.guesses.push(cur); cur = '';
        ctx.save(st); render();
        if (won()) { msg.say('Nice work.', false, true); ctx.finish(true); }
        else if (st.guesses.length >= 6) { msg.say(ans, false, true); ctx.finish(false); }
        return;
      }
      if (cur.length < 5) { cur += k; render(); }
    }
    function shake() { var rows = board.children, r = rows[st.guesses.length]; if (r) { r.classList.remove('fg-shake'); void r.offsetWidth; r.classList.add('fg-shake'); } }
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || typingTarget(e)) return;
      if (e.key === 'Enter') press('+'); else if (e.key === 'Backspace') press('-');
      else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toUpperCase());
    }
    document.addEventListener('keydown', onKey);
    render();
    if (over()) msg.say(won() ? 'Nice work.' : ans, false, true);
    return function () { document.removeEventListener('keydown', onKey); };
  }

  /* ---------------- 2. CLUSTER CONNECTIONS ---------------- */
  function connections(el, ctx) {
    var P = ctx.data, groups = P.groups;
    var st = ctx.saved || { order: shuffle([].concat.apply([], groups.map(function (g) { return g.words; }))), solved: [], mistakes: 0, guessed: [] };
    var sel = [], msg = msgBox();
    var wrap = h('div', { class: 'fg-cn' }), solvedBox = h('div'), tiles = h('div', { class: 'fg-ctiles' }), dots = h('div', { class: 'fg-dots' }), ctrl = h('div', { class: 'fg-row' }), end = h('div');
    wrap.appendChild(h('p', { class: 'fg-help', style: 'margin:0 0 10px' }, 'Create four groups of four. Select four terms, then submit.'));
    [solvedBox, tiles, msg, dots, ctrl, end].forEach(function (x) { wrap.appendChild(x); });
    el.appendChild(wrap);
    function over() { return st.solved.length === 4 || st.mistakes >= 4; }
    function render() {
      clear(solvedBox); clear(tiles); clear(dots); clear(ctrl); clear(end);
      st.solved.forEach(function (gi) { var g = groups[gi]; solvedBox.appendChild(h('div', { class: 'fg-cgroup fg-L' + g.level }, h('b', null, g.name), h('span', null, g.words.join(', ')))); });
      var done = {}; st.solved.forEach(function (gi) { groups[gi].words.forEach(function (w) { done[w] = 1; }); });
      st.order.filter(function (w) { return !done[w]; }).forEach(function (w) {
        tiles.appendChild(h('button', { class: 'fg-ctile' + (sel.indexOf(w) > -1 ? ' sel' : ''), disabled: over(), onclick: function () { toggle(w); } }, w));
      });
      if (!over()) {
        dots.appendChild(document.createTextNode('Mistakes left '));
        for (var i = 0; i < 4; i++) dots.appendChild(h('span', { class: 'fg-dot' + (i < st.mistakes ? ' off' : '') }));
        ctrl.appendChild(h('button', { class: 'fg-btn', onclick: function () { st.order = shuffle(st.order); ctx.save(st); render(); } }, 'Shuffle'));
        ctrl.appendChild(h('button', { class: 'fg-btn', onclick: function () { sel = []; render(); } }, 'Deselect all'));
        ctrl.appendChild(h('button', { class: 'fg-btn primary', disabled: sel.length !== 4, onclick: submit }, 'Submit'));
      } else {
        end.appendChild(h('div', { class: 'fg-endnote' }, st.solved.length === 4 && !st.lost ? 'All four groups found with ' + st.mistakes + ' mistake' + (st.mistakes === 1 ? '' : 's') + '.' : 'Out of mistakes. The remaining groups are revealed above.'));
      }
    }
    function toggle(w) { var i = sel.indexOf(w); if (i > -1) sel.splice(i, 1); else if (sel.length < 4) sel.push(w); render(); }
    function submit() {
      if (sel.length !== 4) return;
      var key = sel.slice().sort().join('|');
      if (st.guessed.indexOf(key) > -1) { msg.say('Already guessed', true); return; }
      st.guessed.push(key);
      var hit = -1, near = false;
      groups.forEach(function (g, gi) {
        if (st.solved.indexOf(gi) > -1) return;
        var n = g.words.filter(function (w) { return sel.indexOf(w) > -1; }).length;
        if (n === 4) hit = gi; else if (n === 3) near = true;
      });
      if (hit > -1) { st.solved.push(hit); sel = []; msg.say('Correct: ' + groups[hit].name); }
      else {
        st.mistakes++; msg.say(near ? 'One away' : 'Not a group', true);
        if (st.mistakes >= 4) {
          st.lost = true;
          groups.map(function (g, gi) { return gi; }).sort(function (a, b) { return groups[a].level - groups[b].level; })
            .forEach(function (gi) { if (st.solved.indexOf(gi) < 0) st.solved.push(gi); });
        }
      }
      ctx.save(st); render();
      if (st.lost) ctx.finish(false); else if (st.solved.length === 4) ctx.finish(true);
    }
    render();
  }

  /* ---------------- 3. HIDDEN TERMS (Strands) ---------------- */
  function strands(el, ctx) {
    var P = ctx.data, R = P.grid.length, C = P.grid[0].length;
    var st = ctx.saved || { found: [] };
    var msg = msgBox(), path = [], dragging = false, hintIdx = -1;
    var keyOf = function (p) { return p.map(function (x) { return x[0] + ',' + x[1]; }).sort().join('|'); };
    var wk = P.words.map(function (w) { return keyOf(w.path); });
    var wrap = h('div', { class: 'fg-st' }), grid = h('div', { class: 'fg-sgrid', role: 'group', 'aria-label': 'Letter grid' }), cur = h('div', { class: 'fg-cur' }), info = h('div', { class: 'fg-help' }), ctrl = h('div', { class: 'fg-row' }), end = h('div');
    wrap.appendChild(h('div', { class: 'fg-theme' }, h('small', null, 'Today\'s theme'), h('b', null, P.theme)));
    [info, cur, grid, msg, ctrl, end].forEach(function (x) { wrap.appendChild(x); });
    el.appendChild(wrap);
    var cells = {};
    for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) {
      (function (r, c) {
        var d = h('div', { class: 'fg-scell', 'data-r': r, 'data-c': c, role: 'button', 'aria-label': 'Letter ' + P.grid[r][c] }, P.grid[r][c]);
        cells[r + ',' + c] = d; grid.appendChild(d);
      })(r, c);
    }
    function over() { return st.found.length === P.words.length; }
    function paint() {
      var foundCell = {};
      st.found.forEach(function (wi) { P.words[wi].path.forEach(function (p) { foundCell[p[0] + ',' + p[1]] = P.words[wi].sp ? 'span' : 'found'; }); });
      var hintCells = {};
      if (hintIdx > -1 && st.found.indexOf(hintIdx) < 0) P.words[hintIdx].path.forEach(function (p) { hintCells[p[0] + ',' + p[1]] = 1; });
      Object.keys(cells).forEach(function (k) {
        var cl = 'fg-scell';
        if (foundCell[k]) cl += ' ' + foundCell[k];
        else if (path.some(function (p) { return p[0] + ',' + p[1] === k; })) cl += ' sel';
        else if (hintCells[k]) cl += ' hint';
        cells[k].className = cl;
      });
      cur.textContent = path.map(function (p) { return P.grid[p[0]][p[1]]; }).join('');
      info.textContent = st.found.length + ' of ' + P.words.length + ' theme words found';
      clear(ctrl); clear(end);
      if (!over()) ctrl.appendChild(h('button', { class: 'fg-btn', onclick: hint }, 'Hint'));
      else end.appendChild(h('div', { class: 'fg-endnote' }, 'Every theme word found.'));
    }
    function hint() {
      var left = P.words.map(function (w, i) { return i; }).filter(function (i) { return st.found.indexOf(i) < 0 && !P.words[i].sp; });
      if (!left.length) left = P.words.map(function (w, i) { return i; }).filter(function (i) { return st.found.indexOf(i) < 0; });
      hintIdx = left[0]; msg.say('Highlighted the cells of one theme word.'); paint();
    }
    function cellAt(e) {
      var t = document.elementFromPoint(e.clientX, e.clientY), d = t && t.closest ? t.closest('.fg-scell') : null;
      return d && grid.contains(d) ? [+d.getAttribute('data-r'), +d.getAttribute('data-c')] : null;
    }
    function has(p) { return path.some(function (q) { return q[0] === p[0] && q[1] === p[1]; }); }
    function foundAt(p) { return st.found.some(function (wi) { return P.words[wi].path.some(function (q) { return q[0] === p[0] && q[1] === p[1]; }); }); }
    function adj(a, b) { return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) === 1; }
    function extend(p) {
      if (!p || foundAt(p)) return;
      var last = path[path.length - 1];
      if (path.length > 1 && path[path.length - 2][0] === p[0] && path[path.length - 2][1] === p[1]) { path.pop(); return; }
      if (last && adj(last, p) && !has(p)) path.push(p);
    }
    function submit() {
      if (path.length < 2) { path = []; paint(); return; }
      var k = keyOf(path), wi = wk.indexOf(k);
      if (wi > -1 && st.found.indexOf(wi) < 0) {
        st.found.push(wi); if (hintIdx === wi) hintIdx = -1;
        msg.say(P.words[wi].sp ? 'Spangram: ' + P.words[wi].w : 'Found ' + P.words[wi].w);
        path = []; ctx.save(st); paint();
        if (over()) ctx.finish(true);
      } else {
        msg.say(path.length < 4 ? 'Too short' : 'Not a theme word', true);
        grid.classList.remove('fg-shake'); void grid.offsetWidth; grid.classList.add('fg-shake');
        path = []; paint();
      }
    }
    grid.addEventListener('pointerdown', function (e) {
      if (over()) return;
      var p = cellAt(e); if (!p || foundAt(p)) return;
      try { grid.setPointerCapture(e.pointerId); } catch (x) {}
      var last = path[path.length - 1];
      if (path.length > 0 && last[0] === p[0] && last[1] === p[1] && path.length > 1) { submit(); return; }
      if (path.length > 0 && adj(last, p) && !has(p)) { path.push(p); paint(); return; }
      path = [p]; dragging = true; paint();
    });
    grid.addEventListener('pointermove', function (e) { if (!dragging) return; extend(cellAt(e)); paint(); });
    grid.addEventListener('pointerup', function () { if (!dragging) return; dragging = false; if (path.length > 1) submit(); });
    paint();
  }

  /* ---------------- 4. BUZZ WORDS (Spelling Bee) ---------------- */
  function bee(el, ctx) {
    var P = ctx.data, L = P.letters.toLowerCase().split(''), center = P.center.toLowerCase();
    var words = P.words;
    function pts(w) { var p = w.length === 4 ? 1 : w.length; if (L.every(function (ch) { return w.indexOf(ch) > -1; })) p += 7; return p; }
    var max = words.reduce(function (a, w) { return a + pts(w); }, 0);
    var RANKS = [['Prospect', 0], ['Intern', .05], ['Associate', .15], ['Manager', .30], ['Director', .45], ['Executive', .60], ['Champion', .70]];
    var st = ctx.saved || { found: [] }, typed = '', outer = shuffle(L.filter(function (x) { return x !== center; }));
    var msg = msgBox(), wrap = h('div', { class: 'fg-bee' }), rankEl = h('div', { class: 'fg-rank' }), found = h('div', { class: 'fg-found' }), inp = h('div', { class: 'fg-input' }), hexes = h('div', { class: 'fg-hexes' }), ctrl = h('div', { class: 'fg-row' }), end = h('div');
    [rankEl, found, inp, hexes, msg, ctrl, end].forEach(function (x) { wrap.appendChild(x); });
    el.appendChild(wrap);
    function score() { return st.found.reduce(function (a, w) { return a + pts(w); }, 0); }
    function rank() { var s = score() / max, r = RANKS[0]; RANKS.forEach(function (x) { if (s >= x[1]) r = x; }); return r; }
    function render() {
      var s = score(), r = rank();
      clear(rankEl);
      rankEl.appendChild(h('div', { class: 'top' }, h('span', null, r[0]), h('span', null, s + ' points')));
      rankEl.appendChild(h('div', { class: 'fg-track' }, h('i', { style: 'width:' + Math.min(100, s / max * 100 / .70) + '%' })));
      rankEl.appendChild(h('div', { class: 'fg-tag', style: 'margin-top:6px' }, st.found.length + ' of ' + words.length + ' words found. Reach Champion to win today.'));
      clear(found);
      if (!st.found.length) found.appendChild(h('span', { class: 'fg-tag' }, 'Your words appear here'));
      st.found.forEach(function (w) { var pg = L.every(function (ch) { return w.indexOf(ch) > -1; }); found.appendChild(h('span', { class: pg ? 'pg' : '' }, w)); });
      clear(inp);
      typed.split('').forEach(function (ch) { inp.appendChild(h('span', { class: ch === center ? 'c' : (L.indexOf(ch) < 0 ? 'x' : '') }, ch)); });
      clear(hexes);
      var cx = 130, cy = 130, rad = 74;
      function hex(ch, x, y, isC) { return h('button', { class: 'fg-hex' + (isC ? ' center' : ''), style: 'left:' + (x - 35) + 'px;top:' + (y - 40) + 'px', onclick: function () { typed += ch; render(); }, 'aria-label': (isC ? 'Required letter ' : 'Letter ') + ch }, ch); }
      hexes.appendChild(hex(center, cx, cy, true));
      outer.forEach(function (ch, i) { var a = i * Math.PI / 3 - Math.PI / 2 + Math.PI / 6; hexes.appendChild(hex(ch, cx + rad * Math.cos(a) * 1, cy + rad * Math.sin(a) * 1, false)); });
      clear(ctrl);
      ctrl.appendChild(h('button', { class: 'fg-btn', onclick: function () { typed = typed.slice(0, -1); render(); } }, 'Delete'));
      ctrl.appendChild(h('button', { class: 'fg-btn', onclick: function () { outer = shuffle(outer); render(); } }, 'Shuffle'));
      ctrl.appendChild(h('button', { class: 'fg-btn primary', onclick: enter }, 'Enter'));
      clear(end);
      if (ctx.result === 'win') end.appendChild(h('div', { class: 'fg-endnote' }, 'Champion rank reached. Keep going for every word.'));
    }
    function enter() {
      var w = typed.toLowerCase(); typed = '';
      if (w.length < 4) msg.say('Too short', true);
      else if (w.indexOf(center) < 0) msg.say('Missing the gold letter', true);
      else if (w.split('').some(function (ch) { return L.indexOf(ch) < 0; })) msg.say('Bad letters', true);
      else if (st.found.indexOf(w) > -1) msg.say('Already found', true);
      else if (words.indexOf(w) < 0) msg.say('Not in today\'s word list', true);
      else {
        st.found.push(w); var pang = L.every(function (ch) { return w.indexOf(ch) > -1; });
        msg.say(pang ? 'Pangram! +' + pts(w) : '+' + pts(w)); ctx.save(st);
        if (score() / max >= .70 && !ctx.result) { ctx.finish(true); msg.say('Champion rank reached.', false, true); }
      }
      render();
    }
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || typingTarget(e)) return;
      if (e.key === 'Enter') enter();
      else if (e.key === 'Backspace') { typed = typed.slice(0, -1); render(); }
      else if (/^[a-zA-Z]$/.test(e.key)) { typed += e.key.toLowerCase(); render(); }
    }
    document.addEventListener('keydown', onKey);
    render();
    return function () { document.removeEventListener('keydown', onKey); };
  }

  /* ---------------- 5 + 6. CROSSWORD and MINI ---------------- */
  function crossword(el, ctx, mini) {
    var P = ctx.data, R = P.rows, C = P.cols;
    var st = ctx.saved || { cells: new Array(R * C).fill('') };
    var msg = msgBox(), dir = 'A', sel = null, inputs = {}, tds = {};
    function white(r, c) { return r >= 0 && c >= 0 && r < R && c < C && P.sol[r][c] !== '.'; }
    function wordAt(r, c, d) {
      var list = d === 'A' ? P.across : P.down;
      return list.filter(function (w) { return d === 'A' ? (w.r === r && c >= w.c && c < w.c + w.len) : (w.c === c && r >= w.r && r < w.r + w.len); })[0] || null;
    }
    var nums = {}; P.across.concat(P.down).forEach(function (w) { nums[w.r + ',' + w.c] = w.n; });
    sel = (function () { for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) if (white(r, c)) return [r, c]; })();
    var wrap = h('div', { class: 'fg-xw' + (mini ? ' big' : '') }), left = h('div'), right = h('div');
    var clueBar = h('div', { class: 'fg-clue' }), board = h('div', { class: 'fg-xgrid', style: 'grid-template-columns:repeat(' + C + ',auto)' });
    var lists = h('div', { class: 'fg-clues' }), ctrl = h('div', { class: 'fg-row' }), end = h('div');
    left.appendChild(clueBar); left.appendChild(board); left.appendChild(msg); left.appendChild(ctrl); left.appendChild(end);
    var liEls = {};
    [['A', 'Across', P.across], ['D', 'Down', P.down]].forEach(function (g) {
      var ol = h('ol');
      g[2].forEach(function (w) {
        var li = h('li', { onclick: function () { dir = g[0]; sel = [w.r, w.c]; paint(true); } }, h('b', null, w.n + '.'), h('span', null, w.clue + ' (' + w.len + ')'));
        liEls[g[0] + w.n] = li; ol.appendChild(li);
      });
      lists.appendChild(h('div', null, h('h4', null, g[1]), ol));
    });
    right.appendChild(lists); wrap.appendChild(left); wrap.appendChild(right); el.appendChild(wrap);
    for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) {
      (function (r, c) {
        if (!white(r, c)) { board.appendChild(h('div', { class: 'fg-xc' })); return; }
        var inp = h('input', {
          type: 'text', maxlength: 2, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Row ' + (r + 1) + ' column ' + (c + 1),
          onclick: function () { if (sel && sel[0] === r && sel[1] === c) { var o = dir === 'A' ? 'D' : 'A'; if (wordAt(r, c, o)) dir = o; } else { sel = [r, c]; if (!wordAt(r, c, dir)) dir = dir === 'A' ? 'D' : 'A'; } paint(false); },
          onfocus: function () { if (!sel || sel[0] !== r || sel[1] !== c) { sel = [r, c]; if (!wordAt(r, c, dir)) dir = dir === 'A' ? 'D' : 'A'; paint(false); } },
          oninput: function (e) {
            if (ctx.result === 'win') return;
            var v = (inp.value || '').toUpperCase().replace(/[^A-Z]/g, '').slice(-1); inp.value = v;
            st.cells[r * C + c] = v; ctx.save(st); clearMarks();
            if (v) step(1); paint(false); checkWin();
          },
          onkeydown: function (e) {
            if (e.key === 'Backspace') { e.preventDefault(); if (ctx.result === 'win') return; if (st.cells[r * C + c]) { st.cells[r * C + c] = ''; } else { step(-1); var s2 = sel; st.cells[s2[0] * C + s2[1]] = ''; } ctx.save(st); clearMarks(); paint(true); }
            else if (e.key === 'ArrowRight') { e.preventDefault(); move(0, 1, 'A'); }
            else if (e.key === 'ArrowLeft') { e.preventDefault(); move(0, -1, 'A'); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); move(1, 0, 'D'); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1, 0, 'D'); }
            else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); var o = dir === 'A' ? 'D' : 'A'; if (wordAt(r, c, o)) dir = o; paint(false); }
          }
        });
        inp.value = st.cells[r * C + c] || '';
        if (ctx.result === 'win') inp.readOnly = true;
        var td = h('div', { class: 'fg-xc w' }, nums[r + ',' + c] ? h('em', null, nums[r + ',' + c]) : null, inp);
        inputs[r + ',' + c] = inp; tds[r + ',' + c] = td; board.appendChild(td);
      })(r, c);
    }
    function wordCells(r, c, d) { var w = wordAt(r, c, d); if (!w) return []; var out = []; for (var i = 0; i < w.len; i++) out.push(d === 'A' ? [w.r, w.c + i] : [w.r + i, w.c]); return out; }
    function step(n) {
      var cs = wordCells(sel[0], sel[1], dir), i = -1;
      cs.forEach(function (p, k) { if (p[0] === sel[0] && p[1] === sel[1]) i = k; });
      if (i > -1 && cs[i + n]) sel = cs[i + n];
    }
    function move(dr, dc, d) {
      var r = sel[0] + dr, c = sel[1] + dc;
      while (r >= 0 && c >= 0 && r < R && c < C && !white(r, c)) { r += dr; c += dc; }
      if (white(r, c)) { sel = [r, c]; if (dir !== d && wordAt(r, c, d)) dir = d; if (!wordAt(r, c, dir)) dir = d; paint(true); }
    }
    function clearMarks() { Object.keys(tds).forEach(function (k) { tds[k].classList.remove('wrong'); }); }
    function paint(focus) {
      var inWord = {}; wordCells(sel[0], sel[1], dir).forEach(function (p) { inWord[p[0] + ',' + p[1]] = 1; });
      Object.keys(tds).forEach(function (k) {
        var cls = tds[k].className.split(' ').filter(function (x) { return x === 'fg-xc' || x === 'w' || x === 'wrong' || x === 'right'; });
        if (k === sel[0] + ',' + sel[1]) cls.push('act'); else if (inWord[k]) cls.push('word');
        tds[k].className = cls.join(' ');
        var rc = k.split(',').map(Number); inputs[k].value = st.cells[rc[0] * C + rc[1]] || '';
      });
      var w = wordAt(sel[0], sel[1], dir);
      clueBar.textContent = w ? (w.n + ' ' + (dir === 'A' ? 'Across' : 'Down') + ': ' + w.clue + ' (' + w.len + ')') : '';
      Object.keys(liEls).forEach(function (k) { liEls[k].className = ''; });
      if (w) liEls[dir + w.n].className = 'on';
      var o = dir === 'A' ? 'D' : 'A', w2 = wordAt(sel[0], sel[1], o); if (w2) liEls[o + w2.n].className = 'on2';
      if (focus !== false) inputs[sel[0] + ',' + sel[1]].focus();
    }
    function allCorrect() { for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) if (white(r, c) && st.cells[r * C + c] !== P.sol[r][c]) return false; return true; }
    function allFilled() { for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) if (white(r, c) && !st.cells[r * C + c]) return false; return true; }
    function checkWin() {
      if (ctx.result === 'win' || !allFilled()) return;
      if (allCorrect()) { ctx.finish(true); done(); }
      else msg.say('The grid is full, but some letters are wrong. Use Check.', true);
    }
    function done() {
      Object.keys(inputs).forEach(function (k) { inputs[k].readOnly = true; });
      clear(ctrl); clear(end); end.appendChild(h('div', { class: 'fg-endnote' }, 'Solved. Nicely done.'));
    }
    function check() {
      var bad = 0;
      Object.keys(tds).forEach(function (k) { var rc = k.split(',').map(Number), v = st.cells[rc[0] * C + rc[1]]; if (v && v !== P.sol[rc[0]][rc[1]]) { tds[k].classList.add('wrong'); bad++; } else tds[k].classList.remove('wrong'); });
      msg.say(bad ? bad + ' letter' + (bad > 1 ? 's are' : ' is') + ' wrong.' : 'Everything entered so far is correct.', !!bad);
    }
    function revealWord() {
      var w = wordAt(sel[0], sel[1], dir); if (!w) return;
      wordCells(sel[0], sel[1], dir).forEach(function (p) { st.cells[p[0] * C + p[1]] = P.sol[p[0]][p[1]]; });
      ctx.save(st); paint(true); checkWin();
    }
    ctrl.appendChild(h('button', { class: 'fg-btn', onclick: check }, 'Check'));
    ctrl.appendChild(h('button', { class: 'fg-btn', onclick: revealWord }, 'Reveal word'));
    if (ctx.result === 'win') done();
    paint(false);
  }

  /* ---------------- 7. BUDGET PIPS ---------------- */
  function pips(el, ctx) {
    var P = ctx.data, R = P.rows, C = P.cols;
    var PIP = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
    var NAMES = ['Marketing', 'Finance', 'Hospitality', 'Management', 'Entrepreneurship', 'Financial Literacy', 'Business Admin', 'Sales'];
    var COLORS = ['#f3d86b', '#8fcf9f', '#8db8f2', '#b69cdf', '#f2a8a0', '#8fd6d6', '#f1b97c', '#c3cf86'];
    var st = ctx.saved || { placed: [] };           // placed: [{k, a:[r,c], b:[r,c], va, vb}]
    var selD = null, flip = false, pend = null;
    var msg = msgBox(), wrap = h('div', { class: 'fg-pp' }), board = h('div', { class: 'fg-pboard', style: 'grid-template-columns:repeat(' + C + ',auto)' }), tray = h('div', { class: 'fg-tray' }), legend = h('div', { class: 'fg-legend' }), ctrl = h('div', { class: 'fg-row' }), end = h('div');
    wrap.appendChild(h('p', { class: 'fg-help' }, 'Pick a domino, tap a square, then tap the touching square to set it down. Tap a placed domino to take it back. Each colored region must meet its rule.'));
    [legend, board, msg, tray, ctrl, end].forEach(function (x) { wrap.appendChild(x); });
    el.appendChild(wrap);
    function ruleLabel(rule) { if (!rule) return ''; return { sum: String(rule.v), eq: '=', ne: '\u2260', lt: '<' + rule.v, gt: '>' + rule.v }[rule.t]; }
    function ruleText(rule) { if (!rule) return 'no rule'; return { sum: 'total = ' + rule.v, eq: 'all equal', ne: 'all different', lt: 'total < ' + rule.v, gt: 'total > ' + rule.v }[rule.t]; }
    function okRule(rule, vals, complete) {
      if (!rule) return true; var sum = vals.reduce(function (a, b) { return a + b; }, 0);
      if (rule.t === 'sum') return complete ? sum === rule.v : sum <= rule.v;
      if (rule.t === 'lt') return sum < rule.v;
      if (rule.t === 'gt') return complete ? sum > rule.v : true;
      if (rule.t === 'eq') return vals.every(function (v) { return v === vals[0]; });
      if (rule.t === 'ne') return vals.filter(function (v, i) { return vals.indexOf(v) === i; }).length === vals.length;
      return true;
    }
    function grid() {
      var g = []; for (var r = 0; r < R; r++) { g.push([]); for (var c = 0; c < C; c++) g[r].push(null); }
      st.placed.forEach(function (p, i) {
        var horiz = p.a[0] === p.b[0];
        g[p.a[0]][p.a[1]] = { v: p.va, i: i, side: horiz ? (p.b[1] > p.a[1] ? 'l' : 'r') : (p.b[0] > p.a[0] ? 'u' : 'd') };
        g[p.b[0]][p.b[1]] = { v: p.vb, i: i, side: horiz ? (p.b[1] > p.a[1] ? 'r' : 'l') : (p.b[0] > p.a[0] ? 'd' : 'u') };
      });
      return g;
    }
    function regionState(g) {
      return P.regions.map(function (rg) {
        var cs = [], vals = [];
        for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) if (P.cells[r][c] && P.regionOf[r][c] === rg.id) { cs.push([r, c]); if (g[r][c]) vals.push(g[r][c].v); }
        var complete = vals.length === cs.length;
        return { id: rg.id, rule: rg.rule, complete: complete, ok: vals.length ? okRule(rg.rule, vals, complete) : true, has: vals.length };
      });
    }
    function over() { return ctx.result === 'win'; }
    function render() {
      var g = grid(), rs = regionState(g);
      var firstCell = {};
      for (var r0 = 0; r0 < R; r0++) for (var c0 = 0; c0 < C; c0++) if (P.cells[r0][c0] && firstCell[P.regionOf[r0][c0]] == null) firstCell[P.regionOf[r0][c0]] = r0 + ',' + c0;
      clear(board);
      for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) {
        (function (r, c) {
          if (!P.cells[r][c]) { board.appendChild(h('div', { class: 'fg-pc hole' })); return; }
          var rid = P.regionOf[r][c], rgs = rs[rid], cell = g[r][c];
          var cls = 'fg-pc' + (cell ? '' : ' empty');
          if (pend && pend[0] === r && pend[1] === c) cls += ' pend';
          else if (pend && !cell && Math.abs(pend[0] - r) + Math.abs(pend[1] - c) === 1) cls += ' cand';
          var d = h('button', { class: cls, onclick: function () { clickCell(r, c); }, 'aria-label': 'Row ' + (r + 1) + ' column ' + (c + 1) + (cell ? ', value ' + cell.v : ', empty') },
            h('span', { class: 'rg', style: 'background:' + COLORS[rid % COLORS.length] }));
          if (firstCell[rid] === r + ',' + c && rgs.rule) {
            d.appendChild(h('span', { class: 'lab' + (rgs.has && !rgs.ok ? ' bad' : (rgs.complete && rgs.ok ? ' good' : '')) }, ruleLabel(rgs.rule)));
            if (rgs.has && !rgs.ok) d.classList.add('bad'); else if (rgs.complete && rgs.ok) d.classList.add('good');
          }
          if (cell) { d.appendChild(h('span', { class: 'die ' + cell.side })); d.appendChild(pipEl(cell.v)); }
          board.appendChild(d);
        })(r, c);
      }
      clear(legend);
      P.regions.forEach(function (rg) { legend.appendChild(h('span', null, h('i', { style: 'background:' + COLORS[rg.id % COLORS.length] }), NAMES[rg.id % NAMES.length] + ': ' + ruleText(rg.rule))); });
      clear(tray);
      var used = {}; st.placed.forEach(function (p) { used[p.k] = 1; });
      P.dominoes.forEach(function (d, k) {
        var a = flip && selD === k ? d[1] : d[0], b = flip && selD === k ? d[0] : d[1];
        tray.appendChild(h('button', { class: 'fg-dom' + (selD === k ? ' sel' : '') + (used[k] || over() ? ' used' : ''), onclick: function () { selD = selD === k ? null : k; flip = false; pend = null; render(); }, 'aria-label': 'Domino ' + d[0] + ' and ' + d[1] },
          h('span', { class: 'half' }, pipEl(a)), h('span', { class: 'half' }, pipEl(b))));
      });
      clear(ctrl);
      if (!over()) {
        ctrl.appendChild(h('button', { class: 'fg-btn', disabled: selD == null, onclick: function () { flip = !flip; render(); } }, 'Flip domino'));
        ctrl.appendChild(h('button', { class: 'fg-btn', disabled: !st.placed.length, onclick: function () { st.placed = []; pend = null; selD = null; ctx.save(st); render(); } }, 'Clear board'));
      }
      clear(end);
      if (over()) end.appendChild(h('div', { class: 'fg-endnote' }, 'Every budget balanced. Solved.'));
    }
    function pipEl(n) { var e = h('div', { class: 'fg-pips' }); for (var i = 0; i < 9; i++) e.appendChild(PIP[n].indexOf(i) > -1 ? h('i') : h('span')); return e; }
    function clickCell(r, c) {
      if (over()) return;
      var g = grid(), cell = g[r][c];
      if (cell) { st.placed.splice(cell.i, 1); pend = null; ctx.save(st); render(); return; }
      if (selD == null) { msg.say('Pick a domino from the tray first.', true); return; }
      if (!pend) { pend = [r, c]; render(); return; }
      if (pend[0] === r && pend[1] === c) { pend = null; render(); return; }
      if (Math.abs(pend[0] - r) + Math.abs(pend[1] - c) !== 1) { pend = [r, c]; render(); return; }
      var d = P.dominoes[selD], a = flip ? d[1] : d[0], b = flip ? d[0] : d[1];
      st.placed.push({ k: selD, a: pend, b: [r, c], va: a, vb: b });
      selD = null; flip = false; pend = null; ctx.save(st);
      var rs = regionState(grid());
      if (st.placed.length === P.dominoes.length && rs.every(function (x) { return x.complete && x.ok; })) { render(); ctx.finish(true); render(); return; }
      if (st.placed.length === P.dominoes.length) msg.say('All dominoes are down, but a region is off. Red labels show which.', true);
      render();
    }
    render();
  }

  /* ---------------- public API ---------------- */
  window.Farm4GlassGames = { mount: mount, games: GAMES.map(function (g) { return g.id; }) };
  function auto() { var el = document.getElementById('games-root'); if (el && !el.__fgMounted) { el.__fgMounted = true; mount(el); } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
})();
