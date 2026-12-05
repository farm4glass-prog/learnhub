/* =========================================================================
   FARM4GLASS — CONDENSED SIDEBAR  v2
   Plain script at the bottom of index.html. script.js needs no change.

   1. Folds groups open / closed on a header click.
   2. Opens the group that holds the page you navigate to.
   3. Keeps the sidebar in the right order, even if another script or old CSS
      tries to move the buttons into LEARN / PLAN / PRACTICE sections.
   ========================================================================= */

(function () {
  // The one true order. Groups are listed by their wrapper id.
  var TOP = [
    'nav-dashboard', 'nav-courses', 'nav-speakers',
    'group-practice', 'nav-planner', 'group-profile', 'group-play', 'group-more',
    'nav-prepared', 'nav-advisor', 'nav-admin'
  ];
  var SUB = {
    'group-practice': ['nav-roleplays', 'nav-practiceExams'],
    'group-profile':  ['nav-analytics', 'nav-closet'],
    'group-play':     ['nav-krillion', 'nav-games'],
    'group-more':     ['nav-leaderboard', 'nav-calendar', 'nav-blog']
  };

  function init() {
    var nav = document.querySelector('#portal .sidebar-nav');
    if (!nav) return;

    // Group headers become real .nav-btn pills so they match your theme.
    nav.querySelectorAll('.nav-group-btn').forEach(function (h) { h.classList.add('nav-btn'); });

    function setOpen(group, open) {
      group.classList.toggle('open', open);
      var head = group.querySelector('.nav-group-btn');
      if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    /* ---- keep the order right ---- */
    function arrange(parent, ids) {
      var els = ids.map(function (id) { return document.getElementById(id); }).filter(Boolean);
      var now = Array.prototype.filter.call(parent.children, function (c) { return els.indexOf(c) > -1; });
      var ok = now.length === els.length && now.every(function (c, i) { return c === els[i]; });
      if (!ok) els.forEach(function (el) { parent.appendChild(el); });
    }
    function enforce() {
      arrange(nav, TOP);
      Object.keys(SUB).forEach(function (gid) {
        var g = document.getElementById(gid);
        var inner = g && g.querySelector('.nav-sub-inner');
        if (inner) arrange(inner, SUB[gid]);
      });
    }

    /* ---- header clicks ----
       Capture phase on the nav, so the click never reaches the older handler
       that closes the phone drawer (a header should just fold, not close it). */
    nav.addEventListener('click', function (e) {
      var head = e.target.closest('.nav-group-btn');
      if (!head || !nav.contains(head)) return;
      e.stopPropagation();

      var group = head.closest('.nav-group');
      var goto = head.getAttribute('data-goto');
      var isOpen = group.classList.contains('open');

      if (goto) {
        if (head.classList.contains('active')) {
          setOpen(group, !isOpen);              // already on that page: just fold
        } else {
          if (typeof window.showTab === 'function') window.showTab(goto);
          setOpen(group, true);
        }
      } else {
        setOpen(group, !isOpen);
      }
    }, true);

    /* ---- follow the active page ---- */
    var lastActive = null;
    function syncActive() {
      var active = nav.querySelector('.nav-btn.active');
      var id = active ? active.id : null;

      nav.querySelectorAll('.nav-group').forEach(function (g) {
        g.classList.toggle('has-active', !!g.querySelector('.nav-sub .nav-btn.active'));
      });

      if (id !== lastActive) {
        lastActive = id;
        var group = active && active.closest('.nav-group');
        if (group) setOpen(group, true);
      }
    }

    function refresh() { enforce(); syncActive(); }

    new MutationObserver(refresh).observe(nav, {
      subtree: true, childList: true,
      attributes: true, attributeFilter: ['class']
    });

    refresh();
    // other scripts finish wiring the sidebar a moment after load
    setTimeout(refresh, 400);
    setTimeout(refresh, 1500);
  }

  if (document.readyState !== 'loading') init();
  else document.addEventListener('DOMContentLoaded', init);
})();
