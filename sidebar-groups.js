/* =========================================================================
   FARM4GLASS — CONDENSED SIDEBAR
   Plain script, loaded at the bottom of index.html. script.js needs no change:
   every item inside a group keeps its id (nav-roleplays, nav-closet, ...), so
   showTab() still highlights the right button on its own. This file only:
     1. opens / closes the groups when a header is clicked
     2. opens the group that holds the page you navigate to
     3. marks the group header when one of its items is the active page
   ========================================================================= */

(function () {
  function init() {
    var nav = document.querySelector('#portal .sidebar-nav');
    if (!nav) return;

    function setOpen(group, open) {
      group.classList.toggle('open', open);
      var head = group.querySelector('.nav-group-btn');
      if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    // Header clicks.
    //  - Headers with data-goto (Profile) are a page AND a group: the first
    //    click goes to the page and opens the group; clicking again while
    //    you're on that page folds it.
    //  - Every other header just opens / closes.
    nav.addEventListener('click', function (e) {
      var head = e.target.closest('.nav-group-btn');
      if (!head || !nav.contains(head)) return;

      var group = head.closest('.nav-group');
      var goto = head.getAttribute('data-goto');
      var isOpen = group.classList.contains('open');

      if (goto) {
        if (head.classList.contains('active')) {
          setOpen(group, !isOpen);
        } else {
          if (typeof window.showTab === 'function') window.showTab(goto);
          setOpen(group, true);
        }
      } else {
        setOpen(group, !isOpen);
      }
    });

    // Follow whatever showTab() highlights. The group only auto-opens when the
    // active page CHANGES, so collapsing a group you're sitting in stays put.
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

    new MutationObserver(syncActive).observe(nav, {
      subtree: true,
      attributes: true,
      attributeFilter: ['class']
    });
    syncActive();
  }

  if (document.readyState !== 'loading') init();
  else document.addEventListener('DOMContentLoaded', init);
})();
