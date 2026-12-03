/* ============================================================
   USER ROUTES — IIFE version
   Registers window.UserRoutes, used by the classic-script
   app.js. Every route returns a view module from window.Views
   (an object with .render and optional .mount / .unmount).
   ============================================================ */

(function () {
  'use strict';

  function view(name) {
    var V = window.Views || {};
    var mod = V[name];
    if (!mod || typeof mod.render !== 'function') {
      return {
        render: function () {
          return '<div class="card"><div class="empty">'
            + '<i class="fas fa-triangle-exclamation" style="color:var(--error)"></i>'
            + '<p>View "' + name + '" is missing.</p>'
            + '<p style="font-size:11px;color:var(--tt);margin-top:8px">'
            +   'Check the browser console for a syntax error in ' + name + '.js, '
            +   'or verify the file is included before routes.js.'
            + '</p>'
            + '</div></div>';
        },
        mount: function () {}
      };
    }
    return mod;
  }

  window.UserRoutes = {
    /* ── auth ─────────────────────────────────────────────── */
    'auth':           function () { return view('auth'); },
    'auth-register':  function () { return view('auth'); },
    'auth-forgot':    function () { return view('auth'); },
    'auth-confirm':   function () { return view('auth'); },

    /* ── core ─────────────────────────────────────────────── */
    'dashboard':      function () { return view('dashboard'); },
    'markets':        function () { return view('markets'); },
    'trade':          function () { return view('trade'); },
    'wallet':         function () { return view('wallet'); },

    /* ── money in ─────────────────────────────────────────── */
    'deposit':        function () { return view('deposit'); },
    'deposit-detail': function () { return view('deposit'); },
    'buy':            function () { return view('buy'); },
    'buy-payment':    function () { return view('buy'); },

    /* ── money out ────────────────────────────────────────── */
    'withdraw':        function () { return view('withdraw'); },
    'withdraw-detail': function () { return view('withdraw'); },

    /* ── growth ───────────────────────────────────────────── */
    'invest':         function () { return view('invest'); },
    'invest-plan':    function () { return view('invest'); },
    'earn':           function () { return view('earn'); },

    /* ── other ────────────────────────────────────────────── */
    'square':         function () { return view('square'); },
    'support':        function () { return view('support'); },
    'notifications':  function () { return view('notifications'); },
    'referral':       function () { return view('referral'); },
    'profile':        function () { return view('profile'); }
  };

})();