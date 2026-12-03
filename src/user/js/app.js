/**
 * ============================================================
 * USER APP — BOOT + SHELL + LOOPS
 * ============================================================
 * The main entry point for the user-facing app.
 *
 * Responsibilities:
 *   • Hydrate session from storage on boot
 *   • Wire router to view renderers
 *   • Render the app shell (topbar, sidebar, bottom nav)
 *   • Mount views into #mainContent
 *   • Start background loops (price sim, payout engine)
 *   • Expose a stable API for view modules to call
 *
 * Public surface (via `window.__itfxApp` and the module export):
 *   • setUser(user)        — update session (triggers rerender)
 *   • navigate(route)      — router.navigate
 *   • toast(msg, type)     — pass-through to toast
 *   • render()             — full rerender
 *
 * Each view module is expected to export a single render function
 * that returns HTML (or `{ html, mount }`) and to receive `app`
 * when it needs to mutate state.
 *
 * @module user/app
 * ============================================================
 */

import { LS } from '../shared/js/constants.js';
import { storage } from '../shared/js/storage.js';
import { toast } from '../shared/js/toast.js';
import { openModal } from '../shared/js/modal.js';
import { normalizeUser, getTotalBalance } from '../shared/js/models.js';
import { esc } from '../shared/js/utils.js';
import { createRouter } from '../shared/js/router.js';
import {
  userRoutes,
  GUEST_ROUTE,
  HOME_ROUTE
} from './routes.js';
import {
  captureIncomingReferral,
  doLogin,
  doRegister,
  doLogout,
  confirmLogout,
  openForgotPassword,
  sendReset,
  togglePwd
} from './js/auth.js';

/* ============================================================
   APP INSTANCE
   ============================================================ */
const App = {
  /** @type {Object|null} Current authenticated user */
  user: null,

  /** @type {ReturnType<typeof createRouter>|null} */
  router: null,

  /* ------------------------------------------------------------
     BOOT
     ------------------------------------------------------------ */
  init() {
    captureIncomingReferral();
    this.hydrateSession();
    this.router = createRouter({
      routes: userRoutes,
      defaultRoute: this.user ? HOME_ROUTE : GUEST_ROUTE,
      onNotFound: (hash) => console.warn('[app] unknown route:', hash)
    });

    // Wire router → view renderer
    this.router.onNavigate((match) => this.renderRoute(match));

    // Expose auth helpers for inline onclick handlers
    window.__itfxAuth = {
      doLogin,
      doRegister,
      doLogout,
      confirmLogout,
      openForgotPassword,
      sendReset,
      togglePwd
    };

    // Expose the app itself
    window.__itfxApp = this;

    // Start loops
    this.startPriceSimulation();
    this.startPayoutEngine();

    // Boot
    this.render();
    this.router.start();
  },

  /* ------------------------------------------------------------
     SESSION
     ------------------------------------------------------------ */
  hydrateSession() {
    const session = storage.get(LS.SESSION, null);
    if (!session) return;
    const users = storage.get(LS.USERS, []) || [];
    const found = users.find(u => u.id === session.id);
    if (found) this.user = normalizeUser(found);
  },

  setUser(user) {
    this.user = user ? normalizeUser(user) : null;
    if (user) {
      // Persist back in case normalizeUser changed shape
      const users = storage.get(LS.USERS, []) || [];
      const idx = users.findIndex(u => u.id === user.id);
      if (idx >= 0) users[idx] = user;
      storage.set(LS.USERS, users);
    }
    this.render();
  },

  saveUser() {
    if (!this.user) return;
    const users = storage.get(LS.USERS, []) || [];
    const idx = users.findIndex(u => u.id === this.user.id);
    if (idx >= 0) users[idx] = this.user;
    storage.set(LS.USERS, users);
  },

  /* ------------------------------------------------------------
     NAVIGATION
     ------------------------------------------------------------ */
  navigate(route, params) {
    this.router.navigate(route, params);
  },

  toast(msg, type, duration) {
    toast(msg, type, duration);
  },

  /* ------------------------------------------------------------
     RENDER PIPELINE
     ------------------------------------------------------------ */
  render() {
    const root = document.getElementById('appRoot');
    if (!root) return;

    // Unauthenticated → only the auth screen
    if (!this.user) {
      root.innerHTML = '<div id="mainContent"></div>';
      // Route is expected to be auth/login/register — render it
      const match = this.router?.current();
      const routeName = match?.name || 'auth';
      const renderer = userRoutes[routeName] || userRoutes.auth;
      const html = this.invokeRenderer(renderer, match?.params || {});
      document.getElementById('mainContent').innerHTML = html;
      this.mountAfterRender(routeName, html);
      return;
    }

    // Authenticated → shell + view
    root.innerHTML = this.renderShell();
    const match = this.router?.current();
    if (match) this.renderRoute(match);
  },

  renderShell() {
    const u = this.user;
    const unread = (u.notifications || []).filter(n => !n.read).length;
    return `
      <div class="app-shell" style="display:flex;min-height:100vh;flex-direction:column">
        ${this.renderTopbar(unread)}
        <div style="display:flex;flex:1">
          ${this.renderSidebar()}
          <main class="main" id="mainContent" style="flex:1;padding:20px;padding-bottom:110px;overflow-y:auto"></main>
        </div>
        ${this.renderBottomNav()}
        <div class="chat-overlay-btn"
             onclick="window.__itfxApp.toggleChatOverlay()"
             style="position:fixed;bottom:100px;right:20px;width:56px;height:56px;border-radius:50%;background:linear-gradient(135deg,var(--primary),var(--navy));color:#fff;font-size:22px;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 8px 28px rgba(26,31,113,.4);z-index:88">
          <i class="fas fa-comment-dots"></i>
        </div>
      </div>`;
  },

  renderTopbar(unread) {
    const u = this.user;
    return `
      <div class="topbar" style="background:rgba(255,255,255,.85);backdrop-filter:blur(16px);padding:14px 20px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(230,233,239,.8);position:sticky;top:0;z-index:50;box-shadow:0 4px 20px -8px rgba(10,14,42,.06)">
        <div style="display:flex;align-items:center;gap:14px">
          <div class="hamburger" onclick="window.__itfxApp.toggleSidebar(true)" style="width:38px;height:38px;border-radius:12px;background:var(--platinum-light);display:flex;align-items:center;justify-content:center;cursor:pointer;border:1px solid var(--gm)">
            <i class="fas fa-bars"></i>
          </div>
          <div style="font-size:18px;font-weight:800;display:flex;align-items:center;gap:10px">
            <span style="width:8px;height:8px;border-radius:50%;background:linear-gradient(135deg,var(--gold),var(--gold-light));box-shadow:0 0 8px rgba(232,176,75,.6)"></span>
            ${esc(this.routeTitle())}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:12px">
          <div class="icon-btn" onclick="window.__itfxApp.navigate('notifications')" style="width:38px;height:38px;border-radius:50%;background:var(--platinum-light);display:flex;align-items:center;justify-content:center;cursor:pointer;border:1px solid var(--gm);position:relative">
            <i class="fas fa-bell"></i>
            ${unread ? `<span style="position:absolute;top:-2px;right:-2px;background:var(--error);color:#fff;font-size:9px;font-weight:800;min-width:16px;height:16px;border-radius:999px;display:flex;align-items:center;justify-content:center;padding:0 4px;border:2px solid #fff">${unread > 99 ? '99+' : unread}</span>` : ''}
          </div>
          <div class="avatar" style="width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,var(--primary),var(--navy));color:#fff;font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:center;cursor:pointer" onclick="window.__itfxApp.navigate('profile')">${esc(u.name.charAt(0).toUpperCase())}</div>
        </div>
      </div>`;
  },

  renderSidebar() {
    const u = this.user;
    const items = [
      ['dashboard', 'fa-home', 'Dashboard'],
      ['markets', 'fa-chart-line', 'Markets'],
      ['trade', 'fa-exchange-alt', 'Trade'],
      ['invest', 'fa-rocket', 'Invest'],
      ['buy', 'fa-shopping-cart', 'Buy Crypto'],
      ['wallet', 'fa-wallet', 'Wallet'],
      ['deposit', 'fa-arrow-down', 'Deposit'],
      ['withdraw', 'fa-arrow-up', 'Withdraw'],
      ['earn', 'fa-coins', 'Earn'],
      ['square', 'fa-comments', 'Square'],
      ['referral', 'fa-gift', 'Referral'],
      ['notifications', 'fa-bell', 'Notifications'],
      ['support', 'fa-headset', 'AI Support'],
      ['profile', 'fa-user', 'Profile']
    ];
    const current = this.router?.current()?.name || '';
    const balance = getTotalBalance(u);
    return `
      <aside class="sidebar" id="sidebar" style="position:fixed;top:0;left:-280px;width:280px;height:100vh;background:rgba(255,255,255,.96);backdrop-filter:blur(20px);border-right:1px solid var(--platinum);z-index:100;display:flex;flex-direction:column;transition:left .3s ease;box-shadow:var(--sh4)">
        <div style="padding:20px;border-bottom:1px solid var(--platinum);display:flex;justify-content:space-between;align-items:center">
          <h2 style="font-size:17px;font-weight:900;letter-spacing:-.5px;background:linear-gradient(135deg,var(--navy),var(--primary));-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text">Investr-tfxCrypto</h2>
          <div onclick="window.__itfxApp.toggleSidebar(false)" style="width:32px;height:32px;border-radius:50%;background:var(--platinum-light);display:flex;align-items:center;justify-content:center;cursor:pointer"><i class="fas fa-times"></i></div>
        </div>
        <div style="padding:8px 0;flex:1;overflow-y:auto">
          ${items.map(([key, icon, label]) => `
            <div class="nav-item ${current === key ? 'active' : ''}"
                 onclick="window.__itfxApp.navigate('${key}')"
                 style="padding:12px 20px;display:flex;align-items:center;gap:14px;font-size:14px;font-weight:600;color:${current === key ? 'var(--primary)' : 'var(--ts)'};cursor:pointer;border-left:3px solid ${current === key ? 'var(--gold)' : 'transparent'};background:${current === key ? 'rgba(26,31,113,.05)' : 'transparent'}">
              <i class="fas ${icon}" style="width:20px;font-size:14px"></i>${label}
            </div>`).join('')}
        </div>
        <div style="padding:16px 20px;border-top:1px solid var(--platinum)">
          <div style="padding:12px;background:var(--platinum-light);border-radius:14px;display:flex;align-items:center;gap:10px;margin-bottom:10px">
            <div style="width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,var(--primary),var(--navy));color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800">${esc(u.name.charAt(0))}</div>
            <div style="flex:1;min-width:0">
              <div style="font-size:13px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(u.name)}</div>
              <div style="font-size:11px;color:var(--ts);font-weight:600">$${balance.toFixed(2)}</div>
            </div>
          </div>
          <button class="btn btn-secondary" style="font-size:12px;padding:10px" onclick="window.__itfxAuth.doLogout()">
            <i class="fas fa-sign-out-alt"></i> Log Out
          </button>
        </div>
      </aside>
      <div id="sidebarOverlay" onclick="window.__itfxApp.toggleSidebar(false)" style="position:fixed;inset:0;background:rgba(10,14,42,.45);z-index:90;display:none"></div>`;
  },

  renderBottomNav() {
    const items = [
      ['dashboard', 'fa-home', 'Home'],
      ['markets', 'fa-chart-line', 'Markets'],
      ['trade', 'fa-exchange-alt', 'Trade'],
      ['invest', 'fa-rocket', 'Invest'],
      ['wallet', 'fa-wallet', 'Wallet']
    ];
    const current = this.router?.current()?.name || '';
    return `
      <nav style="position:fixed;bottom:0;left:50%;transform:translateX(-50%);width:100%;max-width:1440px;background:rgba(255,255,255,.9);backdrop-filter:blur(20px);border-top:1px solid rgba(230,233,239,.8);display:flex;justify-content:space-around;align-items:center;padding:8px 4px;z-index:85;box-shadow:0 -4px 24px rgba(10,14,42,.06)">
        ${items.map(([key, icon, label]) => `
          <div onclick="window.__itfxApp.navigate('${key}')"
               style="display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 10px;cursor:pointer;color:${current === key ? 'var(--primary)' : 'var(--tt)'};font-size:10px;font-weight:700;border-radius:10px;flex:1;max-width:100px">
            <i class="fas ${icon}" style="font-size:19px"></i><span>${label}</span>
          </div>`).join('')}
      </nav>`;
  },

  routeTitle() {
    const name = this.router?.current()?.name || 'Dashboard';
    const titles = {
      dashboard: 'Dashboard', markets: 'Markets', trade: 'Trade', wallet: 'Wallet',
      earn: 'Earn', square: 'Square', profile: 'Profile', support: 'AI Support',
      notifications: 'Notifications', deposit: 'Deposit', withdraw: 'Withdraw',
      buy: 'Buy Crypto', invest: 'Invest', referral: 'Referral Program'
    };
    return titles[name] || 'Dashboard';
  },

  renderRoute(match) {
    // Guard: unauthenticated user trying to see authenticated route
    if (!this.user) {
      if (!['auth', 'login', 'register'].includes(match.name)) {
        this.navigate(GUEST_ROUTE);
        return;
      }
    }
    // Guard: authenticated user shouldn't see auth screens
    if (this.user && ['auth', 'login', 'register'].includes(match.name)) {
      this.navigate(HOME_ROUTE);
      return;
    }

    // Unauthenticated path bypasses shell
    if (!this.user) {
      const root = document.getElementById('appRoot');
      const html = this.invokeRenderer(userRoutes[match.name], match.params);
      root.innerHTML = html;
      return;
    }

    // Authenticated path → swap #mainContent only
    const main = document.getElementById('mainContent');
    if (!main) return;
    const renderer = userRoutes[match.name];
    if (!renderer) {
      main.innerHTML = '<div class="empty"><p>View not found</p></div>';
      return;
    }
    const html = this.invokeRenderer(renderer, match.params);
    main.innerHTML = html;
    this.mountAfterRender(match.name, html);
    // Close sidebar after navigation
    this.toggleSidebar(false);
    window.scrollTo(0, 0);
  },

  invokeRenderer(renderer, params) {
    if (typeof renderer !== 'function') return '<div class="empty"><p>View not found</p></div>';
    try {
      const out = renderer(params || {});
      if (typeof out === 'string') return out;
      if (out && typeof out === 'object' && typeof out.html === 'string') {
        // Defer mount to after HTML is in the DOM
        if (typeof out.mount === 'function') {
          setTimeout(() => { try { out.mount(); } catch (e) { console.error('[mount]', e); } }, 0);
        }
        return out.html;
      }
      return '<div class="empty"><p>Invalid renderer output</p></div>';
    } catch (e) {
      console.error('[render]', e);
      return `<div class="card"><div class="empty"><i class="fas fa-exclamation-triangle" style="color:var(--error)"></i><p>Error rendering view</p><p style="font-size:11px;color:var(--tt);margin-top:8px">${esc(e.message)}</p></div></div>`;
    }
  },

  mountAfterRender(routeName, html) {
    // Reserved for post-render hooks (chart init, scroll restore, etc.)
    // Phases 4+ views can expose a `mount` function directly via the
    // `{ html, mount }` return shape instead of extending this method.
    void routeName; void html;
  },

  /* ------------------------------------------------------------
     SIDEBAR
     ------------------------------------------------------------ */
  toggleSidebar(show) {
    const sb = document.getElementById('sidebar');
    const ov = document.getElementById('sidebarOverlay');
    if (!sb) return;
    const open = show === undefined ? !sb.classList.contains('open') : show;
    sb.style.left = open ? '0' : '-280px';
    sb.classList.toggle('open', open);
    if (ov) ov.style.display = open ? 'block' : 'none';
  },

  /* ------------------------------------------------------------
     CHAT OVERLAY
     ------------------------------------------------------------ */
  toggleChatOverlay() {
    toast('Chat overlay ships in Phase 4 (support.js)', 'info');
  },

  /* ------------------------------------------------------------
     BACKGROUND LOOPS
     ------------------------------------------------------------ */
  startPriceSimulation() {
    // Phase 4 will replace this with price-simulation.js module.
    // For now, no-op — keeps the boot pipeline ready.
  },

  startPayoutEngine() {
    // Phase 4 will wire payout-engine.js.
    // For now, no-op.
  }
};

/* ============================================================
   BOOT
   ============================================================ */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => App.init());
} else {
  App.init();
}

// Expose auth helper shortcuts at module level as well
export {
  doLogin, doRegister, doLogout, confirmLogout,
  openForgotPassword, sendReset, togglePwd
};

export default App;