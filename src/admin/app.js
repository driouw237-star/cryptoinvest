(function () {
  'use strict';

  var viewState = {
    adminUserSearch: '',
    adminKycFilter: 'all',
    adminStatusFilter: 'all',
    adminSortKey: 'joinDate',
    adminSortDir: 'desc',
    chartInstances: {}
  };

  function beforeRender(view) {
    var admin = AuthService.currentAdmin();
    if (view === 'admin-auth') {
      if (admin) { Router.replace('admin-dashboard'); return false; }
      return true;
    }
    if (!admin) { Router.replace('admin-auth'); return false; }
    return true;
  }

  function toggleSidebar(show) {
    var sidebar = document.getElementById('sidebar');
    var overlay = document.getElementById('sidebarOverlay');
    if (!sidebar || !overlay) return;
    var open = (show === undefined) ? !sidebar.classList.contains('open') : !!show;
    sidebar.classList.toggle('open', open);
    overlay.classList.toggle('show', open);
  }

  function doAdminLogout() {
    AuthService.adminSignOut();
    Router.clearHistory();
    Toast.info('Admin logged out');
    Router.replace('admin-auth');
  }

  function renderShell(viewHtml) {
    var admin = AuthService.currentAdmin();
    if (!admin) return '';

    var pendingWithdrawals = DB.admin.withdrawalQueue.list().filter(function(w){ return w.status === 'Pending'; }).length;
    var pendingKyc = DB.admin.kycQueue.list().filter(function(k){ return k.status === 'Pending'; }).length;
    var pendingApprovals = DB.admin.approvals.list().filter(function(a){ return a.status === 'Pending'; }).length;

    var currentView = Router.current().view || 'admin-dashboard';
    var titleKey = currentView.replace('admin-', '');
    var titles = {
      dashboard: 'Dashboard', users: 'User Management', 'user-detail': 'User Profile',
      withdrawals: 'Withdrawal Queue', kyc: 'KYC Review Queue', transactions: 'Transaction Log',
      investments: 'Investment Management', referrals: 'Referral Control', settings: 'Platform Settings',
      audit: 'Audit Log', broadcasts: 'Broadcast Notifications', admins: 'Admin Team',
      tickets: 'Support Chat Monitor', approvals: 'Pending Approvals', health: 'System Health',
      coins: 'Coin & Market Management'
    };

    return `
      <div class="admin-shell">
        <div class="admin-topbar">
          <div class="admin-topbar-left">
            <div class="hamburger" onclick="AdminApp.toggleSidebar(true)"><i class="fas fa-bars"></i></div>
            <div class="admin-page-title">
              <span class="brand-dot"></span>${titles[titleKey] || 'Dashboard'}
              <span class="admin-chip-badge"><i class="fas fa-shield"></i> Admin</span>
            </div>
          </div>
          <div class="admin-topbar-right">
            <div class="icon-btn" onclick="AdminApp.go('admin-approvals')" title="Pending Approvals">
              <i class="fas fa-clipboard-check"></i>
              ${pendingApprovals ? `<span class="badge">${pendingApprovals}</span>` : ''}
            </div>
            <div class="icon-btn" onclick="AdminApp.go('admin-audit')" title="Audit Log"><i class="fas fa-history"></i></div>
            <div class="avatar" title="${admin.name}">${admin.name.charAt(0).toUpperCase()}</div>
          </div>
        </div>
        
        <div style="display:flex;flex:1;overflow:hidden">
          <aside class="sidebar" id="sidebar">
            <div class="sidebar-header"><h2>Investr-tfxCrypto</h2><div class="close-sidebar" onclick="AdminApp.toggleSidebar(false)"><i class="fas fa-times"></i></div></div>
            <div class="nav-list">
              ${renderNavItem('admin-dashboard', 'fa-home', 'Dashboard', currentView)}
              ${renderNavItem('admin-users', 'fa-users', 'User Management', currentView)}
              ${renderNavItem('admin-withdrawals', 'fa-arrow-up', 'Withdrawal Queue', currentView, pendingWithdrawals)}
              ${renderNavItem('admin-kyc', 'fa-id-card', 'KYC Queue', currentView, pendingKyc)}
              ${renderNavItem('admin-approvals', 'fa-clipboard-check', 'Pending Approvals', currentView, pendingApprovals)}
              ${renderNavItem('admin-transactions', 'fa-exchange-alt', 'Transactions', currentView)}
              ${renderNavItem('admin-investments', 'fa-rocket', 'Investments', currentView)}
              ${renderNavItem('admin-referrals', 'fa-gift', 'Referrals', currentView)}
              ${renderNavItem('admin-broadcasts', 'fa-bullhorn', 'Broadcasts', currentView)}
              ${renderNavItem('admin-tickets', 'fa-headset', 'Support Chats', currentView)}
              ${renderNavItem('admin-coins', 'fa-coins', 'Coin Settings', currentView)}
              ${renderNavItem('admin-settings', 'fa-cog', 'Platform Settings', currentView)}
              ${renderNavItem('admin-audit', 'fa-history', 'Audit Log', currentView)}
              ${renderNavItem('admin-health', 'fa-heartbeat', 'System Health', currentView)}
              ${renderNavItem('admin-team', 'fa-user-shield', 'Admin Team', currentView)}
            </div>
            <div class="nav-footer">
              <div class="nav-user">
                <div class="avatar">${admin.name.charAt(0)}</div>
                <div class="nu-info"><div class="nu-name">${admin.name}</div><div class="nu-role">${admin.role}</div></div>
              </div>
              <button class="btn btn-secondary" onclick="AdminApp.doAdminLogout()" style="font-size:12px;padding:10px"><i class="fas fa-sign-out-alt"></i> Log Out</button>
            </div>
          </aside>
          <main class="main" id="mainContent">${viewHtml}</main>
        </div>
      </div>`;
  }

  function renderNavItem(view, icon, label, currentView, badge) {
    return `<div class="nav-item ${currentView === view ? 'active' : ''}" onclick="AdminApp.go('${view}')"><i class="fas ${icon}"></i>${label}${badge ? `<span class="nav-badge">${badge}</span>` : ''}</div>`;
  }

  function handleRouteChange(current) {
    var view = current.view;
    var params = current.params;

    var renderer = window.AdminRoutes[view];
    if (!renderer) {
      document.getElementById('appRoot').innerHTML = '<div class="empty"><p>Admin view not found</p></div>';
      return;
    }

    var html = renderer(params);
    
    var root = document.getElementById('appRoot');
    if (view === 'admin-auth') {
      root.innerHTML = html;
    } else {
      root.innerHTML = renderShell(html);
    }
    
    // Now run mount hooks if they exist
    var V = window.AdminViews || {};
    var titleKey = view.replace('admin-', '');
    var mountFn = V[titleKey] && typeof V[titleKey].mount === 'function' ? V[titleKey].mount : null;

    if (mountFn) {
      setTimeout(function() {
        try { mountFn(); } catch(e) { console.error('[Admin Mount Error]', e); }
      }, 50);
    }
  }

  window.AdminApp = {
    boot: function () {
      Seed.run();
      Router.setRoot(document.getElementById('appRoot'));
      Router.setBeforeRender(beforeRender);
      Router.register(window.AdminRoutes);
      Router.subscribe(handleRouteChange);
      var admin = AuthService.currentAdmin();
      Router.replace(admin ? 'admin-dashboard' : 'admin-auth');
    },
    go: function (v, p) { Router.go(v, p); },
    setViewState: function (k, v) { viewState[k] = v; },
    getViewState: function (k) { return viewState[k]; },
    toggleSidebar: toggleSidebar,
    doAdminLogout: doAdminLogout,
    registerChart: function(id, inst) { viewState.chartInstances[id] = inst; },
    destroyChart: function(id) {
      if (viewState.chartInstances[id] && viewState.chartInstances[id].destroy) viewState.chartInstances[id].destroy();
      delete viewState.chartInstances[id];
    }
  };

  document.addEventListener('DOMContentLoaded', function () { AdminApp.boot(); });
})();