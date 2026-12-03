(function () {
  'use strict';

  function view(name) {
    var V = window.AdminViews || {};
    var mod = V[name];
    if (!mod || typeof mod.render !== 'function') {
      return {
        render: function () {
          return '<div class="card"><div class="empty">'
            + '<i class="fas fa-triangle-exclamation" style="color:var(--error)"></i>'
            + '<p>Admin View "' + name + '" is missing.</p>'
            + '</div></div>';
        }
      };
    }
    return mod;
  }

  window.AdminRoutes = {
    'admin-auth': function (p) { return view('auth').render(p); },
    'admin-dashboard': function (p) { return view('dashboard').render(p); },
    'admin-users': function (p) { return view('users').render(p); },
    'admin-user-detail': function (p) { return view('userDetail').render(p); },
    'admin-withdrawals': function (p) { return view('withdrawals').render(p); },
    'admin-kyc': function (p) { return view('kyc').render(p); },
    'admin-approvals': function (p) { return view('approvals').render(p); },
    'admin-transactions': function (p) { return view('transactions').render(p); },
    'admin-investments': function (p) { return view('investments').render(p); },
    'admin-referrals': function (p) { return view('referrals').render(p); },
    'admin-broadcasts': function (p) { return view('broadcasts').render(p); },
    'admin-tickets': function (p) { return view('tickets').render(p); },
    'admin-coins': function (p) { return view('coins').render(p); },
    'admin-settings': function (p) { return view('settings').render(p); },
    'admin-audit': function (p) { return view('audit').render(p); },
    'admin-health': function (p) { return view('health').render(p); },
    'admin-team': function (p) { return view('team').render(p); },
    'admin-404': function () {
      return '<div class="card"><div class="empty">'
        + '<i class="fas fa-triangle-exclamation" style="color:var(--warn)"></i>'
        + '<p>Page not found</p>'
        + '<button class="btn btn-primary mt-16" onclick="AdminApp.go(\'admin-dashboard\')">Back to Dashboard</button>'
        + '</div></div>';
    }
  };
})();