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
            + '<p style="font-size:11px;color:var(--tt);margin-top:8px">Check console for syntax errors in ' + name + '.js</p>'
            + '</div></div>';
        }
      };
    }
    return mod;
  }

  window.UserRoutes = {
    'auth':           function (p) { return view('auth'); },
    'auth-register':  function (p) { return view('auth'); },
    'auth-forgot':    function (p) { return view('auth'); },

    'dashboard':      function (p) { return view('dashboard'); },
    'markets':        function (p) { return view('markets'); },
    'trade':          function (p) { return view('trade'); },
    'wallet':         function (p) { return view('wallet'); },

    'deposit':        function (p) { return view('deposit'); },
    'deposit-detail': function (p) { return view('deposit'); },
    'buy':            function (p) { return view('buy'); },
    'buy-payment':    function (p) { return view('buy'); },

    'withdraw':        function (p) { return view('withdraw'); },
    'withdraw-detail': function (p) { return view('withdraw'); },

    'invest':         function (p) { return view('invest'); },
    'invest-plan':    function (p) { return view('invest'); },
    'earn':           function (p) { return view('earn'); },

    'square':         function (p) { return view('square'); },
    'support':        function (p) { return view('support'); },
    'notifications':  function (p) { return view('notifications'); },

    'referral':       function (p) { return view('referral'); },
    'profile':        function (p) { return view('profile'); }
  };
})();