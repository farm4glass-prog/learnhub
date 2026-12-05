/* =========================================================================
   FARM4GLASS — CONDENSED SIDEBAR BEHAVIOR
   Opens/closes the .nav-group folders and unfolds the one that holds the
   page you're on. Plain script; no changes to script.js needed.
   ========================================================================= */
(function () {
  function init() {
    var sidebar = document.getElementById('sidebar');
    if (!sidebar) return;
    var groups = sidebar.querySelectorAll('.nav-group');

    function setOpen(group, open) {
      group.classList.toggle('open', open);
      var btn = group.querySelector('.nav-group-btn');
      if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    // click a group header: toggle it (and navigate if it's also a page)
    groups.forEach(function (group) {
      var btn = group.querySelector('.nav-group-btn');
      if (!btn) return;
      btn.addEventListener('click', function () {
        var goto = btn.getAttribute('data-goto');
        var willOpen = !group.classList.contains('open');
        if (goto && typeof window.showTab === 'function') {
          window.showTab(goto);
          willOpen = true;
        }
        setOpen(group, willOpen);
      });
    });

    // keep the group that holds the active page open + highlighted
    function sync() {
      groups.forEach(function (group) {
        var hasActive = !!group.querySelector('.nav-sub-btn.active');
        group.classList.toggle('has-active', hasActive);
        if (hasActive) setOpen(group, true);
      });
    }

    new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        if (mutations[i].target.classList &&
            mutations[i].target.classList.contains('nav-btn')) { sync(); return; }
      }
    }).observe(sidebar, { subtree: true, attributes: true, attributeFilter: ['class'] });

    sync();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
