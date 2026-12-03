(function () {
  'use strict';

  var viewState = {
    depositMethod: null, depositAsset: 'BTC',
    withdrawMethod: null, withdrawAsset: 'BTC',
    buyCoin: null, buyPayMethod: null, buyAmount: '',
    tradePair: 'BTC/USDT', tradeSide: 'buy', tradeType: 'Limit', tradeTimeframe: '1h',
    investPlan: null, walletTab: 'spot', hideZero: false,
    earnTab: 'simple', squareTab: 'discover',
    activeChatId: null, chatOverlayOpen: false,
    marketTab: 'spot', marketSort: 'Market Cap', marketCategory: 'All', marketSearch: '',
    chartInstances: {}, prices: []
  };

  var AUTH_ROUTES = { auth: true, 'auth-register': true, 'auth-forgot': true };

  function beforeRender(view) {
    var user = AuthService.currentUser();
    if (AUTH_ROUTES[view]) {
      if (user && (view === 'auth' || view === 'auth-register')) { Router.replace('dashboard'); return false; }
      return true;
    }
    if (!user) { Router.replace('auth'); return false; }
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

  function toggleProfileMenu(evt) {
    if (evt && evt.stopPropagation) evt.stopPropagation();
    var dd = document.getElementById('profileDD');
    if (dd) dd.classList.toggle('show');
  }

  function doLogout() {
    Object.keys(viewState.chartInstances).forEach(function (k) {
      var c = viewState.chartInstances[k];
      if (c && typeof c.destroy === 'function') c.destroy();
    });
    viewState.chartInstances = {};
    AuthService.signOut();
    Router.clearHistory();
    Modal.close({ silent: true });
    Toast.info('Logged out');
    Router.replace('auth');
  }

  function openLogoutModal() {
    Modal.open(
      '<h2>Log Out</h2>'
      + '<p class="sub">Are you sure you want to log out?</p>'
      + '<div style="display:flex;gap:10px;margin-top:20px">'
      +   '<button class="btn btn-secondary" type="button" data-modal-close>Cancel</button>'
      +   '<button class="btn btn-danger" type="button" id="confirmLogoutBtn">Yes, Log Out</button>'
      + '</div>', { size: 'sm' }
    );
    var btn = document.getElementById('confirmLogoutBtn');
    if (btn) btn.addEventListener('click', doLogout);
  }

  function renderShell(viewHtml) {
    var u = AuthService.currentUser();
    if (!u) return '';
    var unread = (u.notifications || []).filter(function(n){ return !n.read; }).length;
    
    var titles = {
      dashboard:'Dashboard', markets:'Markets', trade:'Trade', wallet:'Wallet',
      earn:'Earn', square:'Square', profile:'Profile', support:'AI Support',
      notifications:'Notifications', deposit:'Deposit', withdraw:'Withdraw',
      buy:'Buy Crypto', 'buy-payment':'Payment', invest:'Invest', 'invest-plan':'Investment Plan',
      'deposit-detail':'Deposit Details', 'withdraw-detail':'Withdrawal Details',
      referral:'Referral Program'
    };
    
    var currentView = Router.current().view || 'dashboard';
    
    // Explicit back-button mapping
    var showBack = false;
    var backRoute = 'dashboard';

    if (currentView === 'deposit') { showBack = true; backRoute = 'dashboard'; }
    else if (currentView === 'deposit-detail') { showBack = true; backRoute = 'deposit'; }
    else if (currentView === 'withdraw') { showBack = true; backRoute = 'dashboard'; }
    else if (currentView === 'withdraw-detail') { showBack = true; backRoute = 'withdraw'; }
    else if (currentView === 'buy') { showBack = true; backRoute = 'dashboard'; }
    else if (currentView === 'buy-payment') { showBack = true; backRoute = 'buy'; }
    else if (currentView === 'invest') { showBack = true; backRoute = 'dashboard'; }
    else if (currentView === 'invest-plan') { showBack = true; backRoute = 'invest'; }
    else if (currentView === 'notifications' || currentView === 'support') { showBack = true; backRoute = 'dashboard'; }
    else if (currentView === 'referral') { showBack = true; backRoute = 'profile'; }

    return `
      <div class="app-shell">
        <div class="topbar">
          <div class="topbar-left">
            ${showBack
              ? `<div class="back-btn" onclick="App.go('${backRoute}')"><i class="fas fa-arrow-left"></i></div>`
              : `<div class="hamburger" onclick="App.toggleSidebar(true)"><i class="fas fa-bars"></i></div>`}
            <div class="page-title"><span class="brand-dot"></span>${titles[currentView] || 'Dashboard'}</div>
          </div>
          <div class="topbar-right">
            <div class="icon-btn" onclick="App.go('notifications')" title="Notifications">
              <i class="fas fa-bell"></i>
              ${unread ? '<span class="badge">' + (unread > 99 ? '99+' : unread) + '</span>' : ''}
            </div>
            <div style="position:relative" data-profile-menu>
              <div class="avatar" onclick="App.toggleProfileMenu(event)">${u.name.charAt(0).toUpperCase()}</div>
              <div class="dropdown" id="profileDD" style="min-width:240px">
                <div class="dd-header"><div><div style="font-size:13px;font-weight:800">${u.name}</div><div style="font-size:11px;color:var(--ts);font-weight:600">${u.email}</div></div></div>
                <div class="dd-item" onclick="App.go('profile')"><i class="fas fa-user"></i>Profile</div>
                <div class="dd-item" onclick="App.go('referral')"><i class="fas fa-gift"></i>Referral Program</div>
                <div class="dd-item" onclick="App.go('notifications')"><i class="fas fa-bell"></i>Notifications</div>
                <div class="dd-item" onclick="App.go('support')"><i class="fas fa-headset"></i>AI Support</div>
                <div class="dd-item" onclick="App.doLogout()" style="color:var(--error)"><i class="fas fa-sign-out-alt" style="color:var(--error)"></i>Log Out</div>
              </div>
            </div>
          </div>
        </div>
        <div style="display:flex;flex:1">
          <aside class="sidebar" id="sidebar">
            <div class="sidebar-header"><h2>Investr-tfxCrypto</h2><div class="close-sidebar" onclick="App.toggleSidebar(false)"><i class="fas fa-times"></i></div></div>
            <div class="nav-list">
              ${renderNavItem('dashboard', 'fa-home', 'Dashboard', currentView)}
              ${renderNavItem('markets', 'fa-chart-line', 'Markets', currentView)}
              ${renderNavItem('trade', 'fa-exchange-alt', 'Trade', currentView)}
              ${renderNavItem('invest', 'fa-rocket', 'Invest', currentView)}
              ${renderNavItem('buy', 'fa-shopping-cart', 'Buy Crypto', currentView)}
              ${renderNavItem('wallet', 'fa-wallet', 'Wallet', currentView)}
              ${renderNavItem('deposit', 'fa-arrow-down', 'Deposit', currentView)}
              ${renderNavItem('withdraw', 'fa-arrow-up', 'Withdraw', currentView)}
              ${renderNavItem('earn', 'fa-coins', 'Earn', currentView)}
              ${renderNavItem('square', 'fa-comments', 'Square', currentView)}
              ${renderNavItem('referral', 'fa-gift', 'Referral', currentView)}
              ${renderNavItem('notifications', 'fa-bell', 'Notifications', currentView)}
              ${renderNavItem('support', 'fa-headset', 'AI Support', currentView)}
              ${renderNavItem('profile', 'fa-user', 'Profile', currentView)}
            </div>
            <div class="nav-footer">
              <div class="nav-user">
                <div class="avatar">${u.name.charAt(0)}</div>
                <div class="nu-info"><div class="nu-name">${u.name}</div><div class="nu-email">${u.email}</div></div>
              </div>
              <button class="btn btn-secondary" onclick="App.doLogout()" style="font-size:12px;padding:10px"><i class="fas fa-sign-out-alt"></i> Log Out</button>
            </div>
          </aside>
          <main class="main" id="mainContent">${viewHtml}</main>
        </div>
        <nav class="bottom-nav">
          ${renderBottomNav('dashboard', 'fa-home', 'Home', currentView)}
          ${renderBottomNav('markets', 'fa-chart-line', 'Markets', currentView)}
          ${renderBottomNav('trade', 'fa-exchange-alt', 'Trade', currentView)}
          ${renderBottomNav('invest', 'fa-rocket', 'Invest', currentView)}
          ${renderBottomNav('wallet', 'fa-wallet', 'Wallet', currentView)}
        </nav>
        <div class="chat-overlay-btn" onclick="App.toggleChatOverlay()" title="Support Chat"><i class="fas fa-comment-dots"></i></div>
        <div class="chat-overlay-panel" id="chatOverlayPanel">
          <div class="chat-overlay-header">
            <h4><i class="fas fa-robot" style="margin-right:6px"></i>Support Chat</h4>
            <button onclick="App.toggleChatOverlay()"><i class="fas fa-times"></i></button>
          </div>
          <div class="chat-overlay-messages" id="overlayChatMsgs"></div>
          <div class="chat-overlay-input">
            <input type="text" id="overlayChatInput" placeholder="Type a message..." onkeydown="if(event.key==='Enter')App.sendOverlayChat()">
            <button onclick="App.sendOverlayChat()"><i class="fas fa-paper-plane"></i></button>
          </div>
        </div>
      </div>`;
  }

  function renderNavItem(view, icon, label, currentView) {
    return `<div class="nav-item ${currentView === view ? 'active' : ''}" onclick="App.go('${view}')"><i class="fas ${icon}"></i>${label}</div>`;
  }
  function renderBottomNav(view, icon, label, currentView) {
    return `<div class="bn-item ${currentView === view ? 'active' : ''}" onclick="App.go('${view}')"><i class="fas ${icon}"></i><span>${label}</span></div>`;
  }

  function handleRouteChange(current) {
    var view = current.view;
    var params = current.params;

    var renderer = window.UserRoutes[view];
    if (!renderer) {
      document.getElementById('appRoot').innerHTML = '<div class="empty"><p>View not found</p></div>';
      return;
    }

    var out = renderer(params);
    var html = (typeof out === 'string') ? out : out.render(params);
    var mountFn = (typeof out === 'object' && out.mount) ? out.mount : null;

    var root = document.getElementById('appRoot');
    if (!AuthService.currentUser() || view === 'auth' || view === 'auth-register' || view === 'auth-forgot') {
      root.innerHTML = html;
    } else {
      root.innerHTML = renderShell(html);
    }

    if (mountFn) {
      setTimeout(function() {
        try { mountFn(); } catch(e) { console.error('[Mount Error]', e); }
      }, 50);
    }
  }

  window.App = {
    boot: function () {
      Seed.run();
      AuthService.captureReferralFromUrl();
      if (window.PriceSim) PriceSim.start();
      if (window.PayoutEngine) PayoutEngine.start();
      Router.setRoot(document.getElementById('appRoot'));
      Router.setBeforeRender(beforeRender);
      Router.register(window.UserRoutes);
      Router.subscribe(handleRouteChange);
      var u = AuthService.currentUser();
      Router.replace(u ? 'dashboard' : 'auth');
    },
    go: function (v, p) { Router.go(v, p); },
    setViewState: function (k, v) { viewState[k] = v; },
    getViewState: function (k) { return viewState[k]; },
    getCurrentUser: function () { return AuthService.currentUser(); },
    toggleSidebar: toggleSidebar,
    toggleProfileMenu: toggleProfileMenu,
    doLogout: doLogout,
    openLogoutModal: openLogoutModal,
    registerChart: function(id, inst) { viewState.chartInstances[id] = inst; },
    destroyChart: function(id) {
      if (viewState.chartInstances[id] && viewState.chartInstances[id].destroy) viewState.chartInstances[id].destroy();
      delete viewState.chartInstances[id];
    },
    toggleChatOverlay: function() {
      viewState.chatOverlayOpen = !viewState.chatOverlayOpen;
      document.getElementById('chatOverlayPanel').classList.toggle('open', viewState.chatOverlayOpen);
    },
    sendOverlayChat: function() {
      var inp = document.getElementById('overlayChatInput');
      var txt = inp.value.trim();
      if (!txt) return;
      inp.value = '';
      document.getElementById('overlayChatMsgs').innerHTML += '<div class="chat-msg user"><div class="chat-avatar">U</div><div class="chat-bubble">'+txt+'</div></div>';
      document.getElementById('overlayChatMsgs').scrollTop = 99999;
      setTimeout(() => {
        document.getElementById('overlayChatMsgs').innerHTML += '<div class="chat-msg bot"><div class="chat-avatar"><i class="fas fa-robot"></i></div><div class="chat-bubble">I am a demo bot. In production, this connects to a real agent.</div></div>';
        document.getElementById('overlayChatMsgs').scrollTop = 99999;
      }, 800);
    }
  };

  document.addEventListener('DOMContentLoaded', function () { App.boot(); });
})();