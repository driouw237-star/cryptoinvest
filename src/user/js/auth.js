/* ============================================================
   USER VIEW — AUTH (Supabase only)
   ------------------------------------------------------------
   Login, register, forgot password, email confirmation.
   Every network call goes through AuthService (which wraps
   supabaseClient.auth.*). No localStorage writes for auth.
   No local-mode fallbacks.

   Prerequisites (must be true or auth will not work):
     • APP_CONFIG.MODE === 'supabase'
     • window.supabaseClient is initialized
     • AuthService is the Supabase-branch one from auth-service.js

   Routes handled:
     auth          → login
     auth-register → signup
     auth-forgot   → forgot password
     auth-confirm  → "check your email" after signup

   Exports:
     window.Views.auth   { render, mount }
     window.AuthLoading  { show, hide, setMessage }
   ============================================================ */

(function () {
  'use strict';

  var V = window.Views = window.Views || {};

  /* ============================================================
     STYLES — injected once, idempotent
     ============================================================ */
  var STYLE_ID = 'auth-view-styles';

  var CSS = ''
    + '.auth-surface{position:relative;min-height:100vh;min-height:100dvh;display:grid;grid-template-columns:1fr;background:radial-gradient(circle at 15% 15%,rgba(26,31,113,.06),transparent 55%),radial-gradient(circle at 85% 85%,rgba(232,176,75,.08),transparent 55%),var(--platinum-light,#F5F6FA);color:var(--tp,#0A0E2A);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;box-sizing:border-box;}'
    + '.auth-surface *,.auth-surface *::before,.auth-surface *::after{box-sizing:border-box;}'
    + '.auth-aside{display:none;}'
    + '.auth-card-wrap{display:flex;align-items:center;justify-content:center;padding:20px 16px;min-height:100vh;min-height:100dvh;}'
    + '.auth-card{width:100%;max-width:440px;background:#fff;border-radius:20px;padding:28px 24px;box-shadow:0 1px 2px rgba(10,14,42,.04),0 20px 60px -20px rgba(10,14,42,.14);border:1px solid rgba(10,14,42,.04);}'
    + '@media (min-width:640px){.auth-card-wrap{padding:40px 24px;}.auth-card{padding:36px 32px;}}'
    + '@media (min-width:1024px){.auth-surface{grid-template-columns:1fr minmax(440px,520px);align-items:stretch;}.auth-aside{display:flex;align-items:center;justify-content:center;padding:56px 64px;background:radial-gradient(circle at 30% 30%,rgba(255,255,255,.08),transparent 60%),linear-gradient(135deg,var(--navy,#0A0E2A) 0%,var(--primary,#1A1F71) 100%);color:#fff;}.auth-card-wrap{min-height:auto;padding:40px;background:var(--platinum-light,#F5F6FA);}.auth-mobile-brand{display:none !important;}}'
    + '.auth-brand{max-width:400px;color:#fff;}'
    + '.auth-logo{display:flex;align-items:center;gap:10px;font-size:18px;font-weight:900;letter-spacing:-.3px;margin-bottom:40px;}'
    + '.auth-logo-dot{display:inline-block;width:10px;height:10px;border-radius:50%;background:linear-gradient(135deg,var(--gold,#E8B04B),#F5C878);box-shadow:0 0 12px rgba(232,176,75,.6);}'
    + '.auth-brand h2{font-size:32px;line-height:1.15;font-weight:900;letter-spacing:-.8px;margin:0 0 16px;}'
    + '.auth-brand p{font-size:15px;line-height:1.6;color:rgba(255,255,255,.7);margin:0 0 32px;}'
    + '.auth-features{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:14px;}'
    + '.auth-features li{display:flex;align-items:center;gap:12px;font-size:13px;font-weight:600;color:rgba(255,255,255,.85);}'
    + '.auth-features i{width:28px;height:28px;border-radius:8px;background:rgba(255,255,255,.1);display:inline-flex;align-items:center;justify-content:center;font-size:12px;color:var(--gold,#E8B04B);flex-shrink:0;}'
    + '.auth-mobile-brand{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:900;letter-spacing:-.3px;color:var(--primary,#1A1F71);margin-bottom:24px;}'
    + '.auth-head{margin-bottom:24px;}'
    + '.auth-head h1{font-size:24px;font-weight:900;letter-spacing:-.5px;margin:0 0 6px;color:var(--tp,#0A0E2A);}'
    + '@media (min-width:640px){.auth-head h1{font-size:26px;}}'
    + '.auth-head p{font-size:14px;color:var(--ts,#64748B);margin:0;line-height:1.5;}'
    + '.auth-banner{display:flex;align-items:flex-start;gap:10px;padding:12px 14px;background:linear-gradient(135deg,rgba(232,176,75,.12),rgba(232,176,75,.06));border:1px solid rgba(232,176,75,.25);border-radius:12px;margin-bottom:20px;font-size:13px;color:var(--tp,#0A0E2A);line-height:1.5;}'
    + '.auth-banner i{color:var(--gold,#E8B04B);flex-shrink:0;margin-top:2px;}'
    + '.auth-form-error{display:flex;align-items:flex-start;gap:8px;padding:12px 14px;background:rgba(220,38,38,.08);border:1px solid rgba(220,38,38,.2);border-radius:10px;margin-bottom:20px;font-size:13px;color:var(--error,#DC2626);font-weight:600;line-height:1.5;}'
    + '.auth-form-error::before{content:"\\f06a";font-family:"Font Awesome 6 Free";font-weight:900;flex-shrink:0;}'
    + '.auth-form-error[hidden]{display:none !important;}'
    + '.auth-field{margin-bottom:16px;}'
    + '.auth-field > label{display:block;font-size:12px;font-weight:800;color:var(--ts,#64748B);text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px;}'
    + '.auth-input-group{position:relative;}'
    + '.auth-input{width:100%;height:48px;padding:0 14px;font-size:15px;font-weight:500;font-family:inherit;color:var(--tp,#0A0E2A);background:var(--platinum-light,#F5F6FA);border:1.5px solid transparent;border-radius:12px;outline:none;transition:border-color .15s,background .15s,box-shadow .15s;-webkit-appearance:none;appearance:none;}'
    + '.auth-input::placeholder{color:var(--tt,#94A3B8);font-weight:400;}'
    + '.auth-input:hover:not(:disabled){background:#EEF0F5;}'
    + '.auth-input:focus{background:#fff;border-color:var(--primary,#1A1F71);box-shadow:0 0 0 3px rgba(26,31,113,.12);}'
    + '.auth-input.error{border-color:var(--error,#DC2626);background:rgba(220,38,38,.03);}'
    + '.auth-input.error:focus{box-shadow:0 0 0 3px rgba(220,38,38,.12);}'
    + '.auth-input-group .auth-input{padding-right:48px;}'
    + '.auth-eye{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:40px;height:40px;border:none;background:transparent;color:var(--ts,#64748B);cursor:pointer;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;font-size:14px;transition:color .15s,background .15s;}'
    + '.auth-eye:hover{color:var(--primary,#1A1F71);background:rgba(10,14,42,.04);}'
    + '.auth-field-err{font-size:12px;font-weight:600;color:var(--error,#DC2626);line-height:1.4;overflow:hidden;opacity:0;max-height:0;margin-top:0;transition:opacity .15s,max-height .2s,margin .2s;}'
    + '.auth-field-err.show{opacity:1;max-height:48px;margin-top:6px;}'
    + '.auth-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px;flex-wrap:wrap;}'
    + '.auth-check{display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;font-weight:500;color:var(--ts,#64748B);user-select:none;}'
    + '.auth-check input{width:18px;height:18px;margin:0;accent-color:var(--primary,#1A1F71);cursor:pointer;flex-shrink:0;}'
    + '.auth-link{background:none;border:none;padding:0;font-size:13px;font-weight:700;color:var(--primary,#1A1F71);cursor:pointer;font-family:inherit;text-decoration:none;}'
    + '.auth-link:hover{text-decoration:underline;}'
    + '.auth-link-strong{background:none;border:none;padding:0;font-size:inherit;font-weight:800;color:var(--primary,#1A1F71);cursor:pointer;font-family:inherit;text-decoration:underline;text-decoration-color:transparent;transition:text-decoration-color .15s;}'
    + '.auth-link-strong:hover{text-decoration-color:currentColor;}'
    + '.auth-btn{width:100%;height:50px;border:none;border-radius:12px;font-size:15px;font-weight:800;font-family:inherit;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;transition:transform .1s,box-shadow .15s,opacity .15s;letter-spacing:-.2px;}'
    + '.auth-btn:active:not(:disabled){transform:scale(.985);}'
    + '.auth-btn:disabled{cursor:not-allowed;opacity:.7;}'
    + '.auth-btn-primary{background:linear-gradient(135deg,var(--primary,#1A1F71),var(--navy,#0A0E2A));color:#fff;box-shadow:0 8px 24px -8px rgba(26,31,113,.4);}'
    + '.auth-btn-primary:hover:not(:disabled){box-shadow:0 12px 28px -8px rgba(26,31,113,.55);}'
    + '.auth-btn .auth-spinner{border-color:rgba(255,255,255,.3);border-top-color:#fff;}'
    + '.auth-spinner{display:inline-block;width:16px;height:16px;border:2px solid rgba(26,31,113,.25);border-top-color:var(--primary,#1A1F71);border-radius:50%;animation:auth-spin .7s linear infinite;}'
    + '@keyframes auth-spin{to{transform:rotate(360deg);}}'
    + '.auth-alt{margin-top:24px;text-align:center;font-size:13px;color:var(--ts,#64748B);font-weight:500;}'
    + '.auth-strength{margin-top:8px;}'
    + '.auth-strength-bar{height:4px;background:var(--platinum,#E6E9EF);border-radius:2px;overflow:hidden;margin-bottom:6px;}'
    + '.auth-strength-fill{height:100%;width:0%;background:var(--error,#DC2626);transition:width .25s,background .25s;}'
    + '.auth-strength-label{font-size:11px;font-weight:700;color:var(--tt,#94A3B8);}'
    + '.auth-strength-label.weak{color:var(--error,#DC2626);}'
    + '.auth-strength-label.fair{color:#F59E0B;}'
    + '.auth-strength-label.good{color:#3B82F6;}'
    + '.auth-strength-label.strong{color:var(--success,#16A34A);}'
    + '.auth-criteria{list-style:none;padding:0;margin:8px 0 0;display:grid;grid-template-columns:1fr 1fr;gap:4px 12px;font-size:11px;font-weight:500;color:var(--tt,#94A3B8);}'
    + '.auth-criteria li{display:flex;align-items:center;gap:6px;}'
    + '.auth-criteria li::before{content:"\\f111";font-family:"Font Awesome 6 Free";font-weight:400;font-size:6px;color:var(--platinum,#E6E9EF);transition:color .15s;}'
    + '.auth-criteria li.met{color:var(--success,#16A34A);}'
    + '.auth-criteria li.met::before{content:"\\f00c";font-size:9px;font-weight:900;color:var(--success,#16A34A);}'
    + '.auth-success{text-align:center;padding:16px 8px;}'
    + '.auth-success-icon{display:inline-flex;align-items:center;justify-content:center;width:72px;height:72px;border-radius:50%;background:rgba(22,163,74,.12);color:var(--success,#16A34A);font-size:32px;margin-bottom:20px;}'
    + '.auth-success h2{font-size:22px;font-weight:900;margin:0 0 8px;color:var(--tp,#0A0E2A);}'
    + '.auth-success p{font-size:14px;color:var(--ts,#64748B);margin:0 0 24px;line-height:1.5;}'
    + '.auth-loading{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 40%,#1A1F71 0%,#0A0E2A 70%);color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;opacity:0;transition:opacity .35s ease;}'
    + '.auth-loading.visible{opacity:1;}'
    + '.auth-loading.hidden{display:none;}'
    + '.auth-loading-mark{position:relative;width:88px;height:88px;margin-bottom:28px;}'
    + '.auth-loading-ring{position:absolute;inset:0;border-radius:50%;border:2px solid rgba(255,255,255,.08);}'
    + '.auth-loading-ring-active{position:absolute;inset:0;border-radius:50%;border:2px solid transparent;border-top-color:var(--gold,#E8B04B);border-right-color:var(--gold,#E8B04B);animation:auth-orbit 1s linear infinite;}'
    + '@keyframes auth-orbit{to{transform:rotate(360deg);}}'
    + '.auth-loading-core{position:absolute;inset:16px;border-radius:50%;background:linear-gradient(135deg,var(--primary,#1A1F71),var(--navy,#0A0E2A));display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 20px rgba(0,0,0,.4);}'
    + '.auth-loading-core::after{content:"I";font-family:Georgia,serif;font-size:32px;font-weight:900;background:linear-gradient(135deg,var(--gold,#E8B04B),#F5C878);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;}'
    + '.auth-loading-brand{font-size:15px;font-weight:900;letter-spacing:.3px;color:#fff;margin-bottom:8px;}'
    + '.auth-loading-status{font-size:12px;font-weight:600;color:rgba(255,255,255,.55);letter-spacing:.2px;min-height:16px;}'
    + '.auth-loading-dots{display:flex;gap:6px;margin-top:20px;}'
    + '.auth-loading-dots span{width:6px;height:6px;border-radius:50%;background:rgba(255,255,255,.2);animation:auth-pulse 1.4s ease-in-out infinite;}'
    + '.auth-loading-dots span:nth-child(2){animation-delay:.2s;}'
    + '.auth-loading-dots span:nth-child(3){animation-delay:.4s;}'
    + '@keyframes auth-pulse{0%,80%,100%{background:rgba(255,255,255,.2);transform:scale(.8);}40%{background:var(--gold,#E8B04B);transform:scale(1);}}'
    + '@media (prefers-reduced-motion: reduce){.auth-surface *,.auth-surface *::before,.auth-surface *::after,.auth-loading *{animation-duration:.001ms !important;transition-duration:.001ms !important;}}';

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ============================================================
     LOADING OVERLAY — public API
     ============================================================ */
  var loadingEl = null;
  var loadingStatusEl = null;
  var loadingTimer = null;

  function ensureLoading() {
    if (loadingEl && document.body.contains(loadingEl)) return;
    injectStyles();
    loadingEl = document.createElement('div');
    loadingEl.className = 'auth-loading hidden';
    loadingEl.setAttribute('role', 'status');
    loadingEl.setAttribute('aria-live', 'polite');
    loadingEl.innerHTML =
        '<div class="auth-loading-mark">'
      +   '<div class="auth-loading-ring"></div>'
      +   '<div class="auth-loading-ring-active"></div>'
      +   '<div class="auth-loading-core"></div>'
      + '</div>'
      + '<div class="auth-loading-brand">Investr-tfxCrypto</div>'
      + '<div class="auth-loading-status" id="authLoadingStatus">Loading…</div>'
      + '<div class="auth-loading-dots"><span></span><span></span><span></span></div>';
    document.body.appendChild(loadingEl);
    loadingStatusEl = loadingEl.querySelector('#authLoadingStatus');
  }

  function showLoading(message) {
    ensureLoading();
    if (loadingStatusEl) loadingStatusEl.textContent = message || 'Loading…';
    loadingEl.classList.remove('hidden');
    requestAnimationFrame(function () { loadingEl.classList.add('visible'); });
  }

  function setLoadingMessage(message) {
    if (loadingStatusEl) loadingStatusEl.textContent = message || 'Loading…';
  }

  function hideLoading() {
    if (!loadingEl) return;
    loadingEl.classList.remove('visible');
    if (loadingTimer) clearTimeout(loadingTimer);
    loadingTimer = setTimeout(function () {
      if (loadingEl) loadingEl.classList.add('hidden');
      loadingEl = null;
      loadingStatusEl = null;
    }, 400);
  }

  window.AuthLoading = Object.freeze({
    show: showLoading,
    hide: hideLoading,
    setMessage: setLoadingMessage
  });

  /* ============================================================
     HELPERS
     ============================================================ */
  function q(id) { return document.getElementById(id); }
  function val(id) { var el = q(id); return el ? String(el.value || '') : ''; }

  function setFieldError(inputId, errId, msg) {
    var inp = q(inputId), err = q(errId);
    if (inp) inp.classList.add('error');
    if (err) { err.textContent = msg || ''; err.classList.add('show'); }
  }
  function clearFieldError(inputId, errId) {
    var inp = q(inputId), err = q(errId);
    if (inp) inp.classList.remove('error');
    if (err) { err.textContent = ''; err.classList.remove('show'); }
  }
  function showFormError(id, msg) {
    var el = q(id);
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
  }
  function clearFormError(id) { showFormError(id, ''); }

  function setBusy(btn, text) {
    if (!btn) return;
    btn.disabled = true;
    btn.dataset._label = btn.innerHTML;
    btn.innerHTML = '<span class="auth-spinner"></span><span>' + esc(text) + '</span>';
  }
  function setBusyDone(btn) {
    if (!btn) return;
    btn.disabled = false;
    if (btn.dataset._label) btn.innerHTML = btn.dataset._label;
    delete btn.dataset._label;
  }

  function bindPwdToggle(toggleId, inputId) {
    var btn = q(toggleId), inp = q(inputId);
    if (!btn || !inp) return;
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      var showing = inp.type === 'text';
      inp.type = showing ? 'password' : 'text';
      btn.innerHTML = showing ? '<i class="fas fa-eye"></i>' : '<i class="fas fa-eye-slash"></i>';
      btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      inp.focus();
    });
  }

  /* ============================================================
     SUPABASE ERROR → FRIENDLY MESSAGE
     ============================================================ */
  function friendlyAuthError(raw) {
    if (!raw) return 'Something went wrong. Please try again.';
    var msg = String(raw.message || raw.error_description || raw.error || raw);

    if (/Invalid login credentials/i.test(msg))            return 'Incorrect email or password. Please try again.';
    if (/Email not confirmed/i.test(msg))                  return 'Please check your inbox and confirm your email before signing in.';
    if (/User already registered|already been registered|already exists/i.test(msg)) return 'An account with this email already exists. Try signing in instead.';
    if (/Password should be at least/i.test(msg))          return 'Password is too weak. Use at least 8 characters with mixed case and a number.';
    if (/Unable to validate email address/i.test(msg))     return 'That email address looks invalid. Please check it.';
    if (/For security purposes|rate limit|too many requests/i.test(msg)) return 'Too many attempts. Please wait a moment and try again.';
    if (/Signups not allowed/i.test(msg))                  return 'New signups are currently disabled. Contact support.';
    if (/Email link is invalid or has expired/i.test(msg)) return 'That reset link has expired. Please request a new one.';
    if (/Network|Failed to fetch/i.test(msg))              return 'Unable to reach the server. Check your connection and try again.';
    return msg;
  }

  /* ============================================================
     SHARED PARTIALS
     ============================================================ */
  function brandAside() {
    return ''
      + '<div class="auth-brand">'
      +   '<div class="auth-logo"><span class="auth-logo-dot"></span>Investr-tfxCrypto</div>'
      +   '<h2>Digital asset banking, done right.</h2>'
      +   '<p>Trade, invest, and grow your crypto portfolio with institutional-grade security and 24/7 support.</p>'
      +   '<ul class="auth-features">'
      +     '<li><i class="fas fa-shield-halved"></i> Insured & regulated custody</li>'
      +     '<li><i class="fas fa-bolt"></i> Instant deposits & withdrawals</li>'
      +     '<li><i class="fas fa-chart-line"></i> Up to 50% ROI on curated plans</li>'
      +   '</ul>'
      + '</div>';
  }

  function mobileBrand() {
    return '<div class="auth-mobile-brand"><span class="auth-logo-dot"></span><span>Investr-tfxCrypto</span></div>';
  }

  /* ============================================================
     LOGIN TEMPLATE
     ============================================================ */
  function loginTemplate() {
    var pending = (typeof AuthService !== 'undefined' && AuthService.getPendingReferral)
      ? AuthService.getPendingReferral()
      : null;

    return ''
      + '<div class="auth-surface">'
      +   '<aside class="auth-aside">' + brandAside() + '</aside>'
      +   '<div class="auth-card-wrap"><div class="auth-card">'
      +     mobileBrand()

      +     (pending
            ? '<div class="auth-banner"><i class="fas fa-gift"></i>'
              + '<span>You were referred with code <strong>' + esc(pending) + '</strong>. '
              + 'Create an account to unlock bonuses after your first investment.</span></div>'
            : '')

      +     '<div class="auth-head">'
      +       '<h1>Welcome back</h1>'
      +       '<p>Sign in to continue to your account</p>'
      +     '</div>'

      +     '<div class="auth-form-error" id="authFormError" hidden></div>'

      +     '<form id="loginForm" novalidate autocomplete="on">'

      +       '<div class="auth-field">'
      +         '<label for="loginEmail">Email</label>'
      +         '<input type="email" id="loginEmail" name="email" class="auth-input" '
      +           'placeholder="you@example.com" autocomplete="username" '
      +           'autocapitalize="off" spellcheck="false" inputmode="email">'
      +         '<div class="auth-field-err" id="loginEmailErr"></div>'
      +       '</div>'

      +       '<div class="auth-field">'
      +         '<label for="loginPass">Password</label>'
      +         '<div class="auth-input-group">'
      +           '<input type="password" id="loginPass" name="password" class="auth-input" '
      +             'placeholder="Enter your password" autocomplete="current-password">'
      +           '<button type="button" class="auth-eye" id="loginPwdToggle" '
      +             'aria-label="Show password" tabindex="-1"><i class="fas fa-eye"></i></button>'
      +         '</div>'
      +         '<div class="auth-field-err" id="loginPassErr"></div>'
      +       '</div>'

      +       '<div class="auth-row">'
      +         '<label class="auth-check"><input type="checkbox" id="rememberMe"><span>Remember me</span></label>'
      +         '<button type="button" class="auth-link" id="forgotLink">Forgot password?</button>'
      +       '</div>'

      +       '<button type="submit" class="auth-btn auth-btn-primary" id="loginBtn">Sign in</button>'

      +     '</form>'

      +     '<div class="auth-alt">'
      +       'New here? '
      +       '<button type="button" class="auth-link-strong" id="toRegisterBtn">Create an account</button>'
      +     '</div>'

      +   '</div></div>'
      + '</div>';
  }

  /* ============================================================
     REGISTER TEMPLATE
     ============================================================ */
  function registerTemplate() {
    var pending = (typeof AuthService !== 'undefined' && AuthService.getPendingReferral)
      ? AuthService.getPendingReferral()
      : null;

    return ''
      + '<div class="auth-surface">'
      +   '<aside class="auth-aside">' + brandAside() + '</aside>'
      +   '<div class="auth-card-wrap"><div class="auth-card">'
      +     mobileBrand()

      +     (pending
            ? '<div class="auth-banner"><i class="fas fa-gift"></i>'
              + '<span>You were referred with code <strong>' + esc(pending) + '</strong>. '
              + 'Complete your first investment to earn your referrer a bonus.</span></div>'
            : '')

      +     '<div class="auth-head">'
      +       '<h1>Create your account</h1>'
      +       '<p>Join thousands of investors. Takes less than a minute.</p>'
      +     '</div>'

      +     '<div class="auth-form-error" id="authFormError" hidden></div>'

      +     '<form id="registerForm" novalidate autocomplete="on">'

      +       '<div class="auth-field">'
      +         '<label for="regName">Full name</label>'
      +         '<input type="text" id="regName" name="name" class="auth-input" '
      +           'placeholder="Jane Doe" autocomplete="name" autocapitalize="words">'
      +         '<div class="auth-field-err" id="regNameErr"></div>'
      +       '</div>'

      +       '<div class="auth-field">'
      +         '<label for="regEmail">Email address</label>'
      +         '<input type="email" id="regEmail" name="email" class="auth-input" '
      +           'placeholder="you@example.com" autocomplete="email" '
      +           'autocapitalize="off" spellcheck="false" inputmode="email">'
      +         '<div class="auth-field-err" id="regEmailErr"></div>'
      +       '</div>'

      +       '<div class="auth-field">'
      +         '<label for="regPass">Password</label>'
      +         '<div class="auth-input-group">'
      +           '<input type="password" id="regPass" name="password" class="auth-input" '
      +             'placeholder="At least 8 characters" autocomplete="new-password">'
      +           '<button type="button" class="auth-eye" id="regPwdToggle" '
      +             'aria-label="Show password" tabindex="-1"><i class="fas fa-eye"></i></button>'
      +         '</div>'
      +         '<div class="auth-field-err" id="regPassErr"></div>'
      +         '<div class="auth-strength">'
      +           '<div class="auth-strength-bar"><div class="auth-strength-fill" id="strengthFill"></div></div>'
      +           '<div class="auth-strength-label" id="strengthLabel"></div>'
      +           '<ul class="auth-criteria">'
      +             '<li data-crit="length">8+ characters</li>'
      +             '<li data-crit="upper">Uppercase letter</li>'
      +             '<li data-crit="lower">Lowercase letter</li>'
      +             '<li data-crit="digit">Number</li>'
      +           '</ul>'
      +         '</div>'
      +       '</div>'

      +       '<div class="auth-field">'
      +         '<label for="regConfirm">Confirm password</label>'
      +         '<div class="auth-input-group">'
      +           '<input type="password" id="regConfirm" name="confirm" class="auth-input" '
      +             'placeholder="Re-enter your password" autocomplete="new-password">'
      +           '<button type="button" class="auth-eye" id="regConfirmToggle" '
      +             'aria-label="Show password" tabindex="-1"><i class="fas fa-eye"></i></button>'
      +         '</div>'
      +         '<div class="auth-field-err" id="regConfirmErr"></div>'
      +       '</div>'

      +       '<div class="auth-field">'
      +         '<label class="auth-check" style="text-transform:none;letter-spacing:0;font-size:13px;color:var(--ts,#64748B);font-weight:500;">'
      +           '<input type="checkbox" id="regTerms">'
      +           '<span>I agree to the Terms of Service and Privacy Policy</span>'
      +         '</label>'
      +       '</div>'

      +       '<button type="submit" class="auth-btn auth-btn-primary" id="regBtn" style="margin-top:4px">'
      +         'Create account'
      +       '</button>'

      +     '</form>'

      +     '<div class="auth-alt">'
      +       'Already have an account? '
      +       '<button type="button" class="auth-link-strong" id="toLoginBtn">Sign in</button>'
      +     '</div>'

      +   '</div></div>'
      + '</div>';
  }

  /* ============================================================
     FORGOT TEMPLATE
     ============================================================ */
  function forgotTemplate() {
    return ''
      + '<div class="auth-surface">'
      +   '<aside class="auth-aside">' + brandAside() + '</aside>'
      +   '<div class="auth-card-wrap"><div class="auth-card">'
      +     mobileBrand()

      +     '<div class="auth-head">'
      +       '<h1>Reset your password</h1>'
      +       '<p>Enter your email and we&rsquo;ll send you a reset link.</p>'
      +     '</div>'

      +     '<div class="auth-form-error" id="authFormError" hidden></div>'

      +     '<div id="forgotFormWrap">'
      +       '<form id="forgotForm" novalidate autocomplete="on">'
      +         '<div class="auth-field">'
      +           '<label for="forgotEmail">Email address</label>'
      +           '<input type="email" id="forgotEmail" name="email" class="auth-input" '
      +             'placeholder="you@example.com" autocomplete="email" '
      +             'autocapitalize="off" spellcheck="false" inputmode="email">'
      +           '<div class="auth-field-err" id="forgotEmailErr"></div>'
      +         '</div>'
      +         '<button type="submit" class="auth-btn auth-btn-primary" id="forgotBtn">'
      +           'Send reset link'
      +         '</button>'
      +       '</form>'
      +     '</div>'

      +     '<div id="forgotSuccess" hidden>'
      +       '<div class="auth-success">'
      +         '<div class="auth-success-icon"><i class="fas fa-circle-check"></i></div>'
      +         '<h2>Check your inbox</h2>'
      +         '<p>If an account exists with that email, you will receive a reset link shortly.</p>'
      +         '<button type="button" class="auth-btn auth-btn-primary" id="backToLoginFromSuccess">Back to sign in</button>'
      +       '</div>'
      +     '</div>'

      +     '<div class="auth-alt" id="forgotBackWrap">'
      +       '<button type="button" class="auth-link-strong" id="backToLoginBtn">&larr; Back to sign in</button>'
      +     '</div>'

      +   '</div></div>'
      + '</div>';
  }

  /* ============================================================
     EMAIL CONFIRMATION TEMPLATE
     ============================================================ */
  function emailConfirmationTemplate(email) {
    return ''
      + '<div class="auth-surface">'
      +   '<aside class="auth-aside">' + brandAside() + '</aside>'
      +   '<div class="auth-card-wrap"><div class="auth-card">'
      +     mobileBrand()
      +     '<div class="auth-success">'
      +       '<div class="auth-success-icon"><i class="fas fa-envelope"></i></div>'
      +       '<h2>Check your email</h2>'
      +       '<p>We sent a confirmation link to <strong>' + esc(email) + '</strong>. '
      +         'Click it to finish setting up your account.</p>'
      +       '<button type="button" class="auth-btn auth-btn-primary" id="backToLoginFromConfirm">'
      +         'Back to sign in'
      +       '</button>'
      +     '</div>'
      +   '</div></div>'
      + '</div>';
  }

  /* ============================================================
     RENDER
     ============================================================ */
  function render() {
    injectStyles();
    var current = (Router.current && Router.current()) || {};
    var view = current.view || 'auth';
    if (view === 'auth-register') return registerTemplate();
    if (view === 'auth-forgot')   return forgotTemplate();
    if (view === 'auth-confirm')  return emailConfirmationTemplate((current.params || {}).email || '');
    return loginTemplate();
  }

  /* ============================================================
     MOUNT
     ============================================================ */
  function mount() {
    var current = (Router.current && Router.current()) || {};
    var view = current.view || 'auth';
    if (view === 'auth-register') return mountRegister();
    if (view === 'auth-forgot')   return mountForgot();
    if (view === 'auth-confirm')  return mountConfirm();
    return mountLogin();
  }

  function autofocusDesktop(id) {
    if (window.matchMedia && window.matchMedia('(min-width: 768px)').matches) {
      setTimeout(function () { var el = q(id); if (el) el.focus(); }, 60);
    }
  }

  /* ─── Login ─────────────────────────────────────────────── */
  function mountLogin() {
    var form = q('loginForm');
    if (!form) return;
    bindPwdToggle('loginPwdToggle', 'loginPass');
    form.addEventListener('submit', handleLogin);
    var toReg = q('toRegisterBtn');
    if (toReg) toReg.addEventListener('click', function () { Router.replace('auth-register'); });
    var forgot = q('forgotLink');
    if (forgot) forgot.addEventListener('click', function () { Router.replace('auth-forgot'); });
    autofocusDesktop('loginEmail');
  }

  function handleLogin(e) {
    e.preventDefault();
    clearFormError('authFormError');
    clearFieldError('loginEmail', 'loginEmailErr');
    clearFieldError('loginPass',  'loginPassErr');

    var email = val('loginEmail').trim();
    var pass  = val('loginPass');
    var hasErr = false;
    if (!email || !Validators.isEmail(email)) {
      setFieldError('loginEmail', 'loginEmailErr', 'Enter a valid email address');
      hasErr = true;
    }
    if (!pass) { setFieldError('loginPass', 'loginPassErr', 'Password is required'); hasErr = true; }
    if (hasErr) return;

    if (typeof AuthService === 'undefined' || typeof AuthService.signIn !== 'function') {
      var noAuth = 'Auth is not configured. Reload the page or contact support.';
      showFormError('authFormError', noAuth);
      Toast.error(noAuth);
      return;
    }

    var btn = q('loginBtn');
    setBusy(btn, 'Signing in…');
    showLoading('Verifying credentials…');

    Promise.resolve()
      .then(function () { return AuthService.signIn(email, pass); })
      .then(function (result) {
        if (!result || !result.user) {
          setBusyDone(btn);
          hideLoading();
          var msg = friendlyAuthError({ message: (result && result.error) || 'Invalid credentials' });
          showFormError('authFormError', msg);
          Toast.error(msg);
          return;
        }
        setLoadingMessage('Welcome back…');
        Toast.success('Welcome back, ' + (result.user.name || 'trader').split(' ')[0]);
        Router.clearHistory();
        Router.replace('dashboard');
        setTimeout(hideLoading, 500);
      })
      .catch(function (err) {
        setBusyDone(btn);
        hideLoading();
        var msg = friendlyAuthError(err);
        showFormError('authFormError', msg);
        Toast.error(msg);
      });
  }

  /* ─── Register ──────────────────────────────────────────── */
  function mountRegister() {
    var form = q('registerForm');
    if (!form) return;
    bindPwdToggle('regPwdToggle',     'regPass');
    bindPwdToggle('regConfirmToggle', 'regConfirm');
    bindStrength();
    bindConfirmMatch();
    form.addEventListener('submit', handleRegister);
    var toLogin = q('toLoginBtn');
    if (toLogin) toLogin.addEventListener('click', function () { Router.replace('auth'); });
    autofocusDesktop('regName');
  }

  function handleRegister(e) {
    e.preventDefault();
    clearFormError('authFormError');
    ['regName','regEmail','regPass','regConfirm'].forEach(function (id) {
      clearFieldError(id, id + 'Err');
    });

    var name    = val('regName').trim();
    var email   = val('regEmail').trim();
    var pass    = val('regPass');
    var confirm = val('regConfirm');
    var terms   = q('regTerms') ? q('regTerms').checked : false;

    var hasErr = false;
    if (name.length < 2) { setFieldError('regName', 'regNameErr', 'Enter your full name (at least 2 characters)'); hasErr = true; }
    if (!Validators.isEmail(email)) { setFieldError('regEmail', 'regEmailErr', 'Enter a valid email address'); hasErr = true; }
    var pwdCheck = Validators.validatePassword(pass);
    if (!pwdCheck.ok) { setFieldError('regPass', 'regPassErr', pwdCheck.error); hasErr = true; }
    if (pass !== confirm) { setFieldError('regConfirm', 'regConfirmErr', 'Passwords do not match'); hasErr = true; }
    if (!terms) { showFormError('authFormError', 'Please accept the Terms of Service to continue.'); hasErr = true; }
    if (hasErr) return;

    if (typeof AuthService === 'undefined' || typeof AuthService.signUp !== 'function') {
      var noAuth = 'Signup is not configured. Reload the page or contact support.';
      showFormError('authFormError', noAuth);
      Toast.error(noAuth);
      return;
    }

    var btn = q('regBtn');
    setBusy(btn, 'Creating account…');
    showLoading('Creating your account…');

    Promise.resolve()
      .then(function () {
        return AuthService.signUp({
          name: name,
          email: email,
          password: pass,
          confirmPassword: confirm,
          termsAccepted: terms
        });
      })
      .then(function (result) {
        if (!result || !result.user) {
          setBusyDone(btn);
          hideLoading();
          var msg = friendlyAuthError({ message: (result && result.error) || 'Registration failed' });
          showFormError('authFormError', msg);
          Toast.error(msg);
          return;
        }
        if (result.session === null) {
          setLoadingMessage('Verifying email…');
          setTimeout(function () {
            hideLoading();
            Router.replace('auth-confirm', { email: email });
          }, 400);
          return;
        }
        setLoadingMessage('Welcome, ' + (result.user.name || 'trader').split(' ')[0] + '!');
        Toast.success('Welcome, ' + (result.user.name || 'trader').split(' ')[0] + '!');
        Router.clearHistory();
        Router.replace('dashboard');
        setTimeout(hideLoading, 500);
      })
      .catch(function (err) {
        setBusyDone(btn);
        hideLoading();
        var msg = friendlyAuthError(err);
        showFormError('authFormError', msg);
        Toast.error(msg);
      });
  }

  function bindStrength() {
    var pwd = q('regPass');
    if (!pwd) return;
    pwd.addEventListener('input', function () {
      updateStrength(pwd.value);
      clearFieldError('regPass', 'regPassErr');
    });
    updateStrength(pwd.value);
  }

  function updateStrength(pwd) {
    var checks = {
      length: pwd.length >= 8,
      upper:  /[A-Z]/.test(pwd),
      lower:  /[a-z]/.test(pwd),
      digit:  /\d/.test(pwd)
    };
    var met = 0;
    Object.keys(checks).forEach(function (k) {
      if (checks[k]) met++;
      var el = document.querySelector('[data-crit="' + k + '"]');
      if (el) el.classList.toggle('met', checks[k]);
    });

    var fill = q('strengthFill');
    var label = q('strengthLabel');
    if (!fill || !label) return;

    var level, width, text;
    if (!pwd)          { level = ''; width = 0;   text = ''; }
    else if (met <= 1) { level = 'weak';   width = 25;  text = 'Too weak'; }
    else if (met === 2){ level = 'fair';   width = 50;  text = 'Fair'; }
    else if (met === 3){ level = 'good';   width = 75;  text = 'Good'; }
    else               { level = 'strong'; width = 100; text = 'Strong'; }

    fill.style.width = width + '%';
    fill.style.background = ({
      weak:   'var(--error,#DC2626)',
      fair:   '#F59E0B',
      good:   '#3B82F6',
      strong: 'var(--success,#16A34A)'
    })[level] || 'transparent';

    label.textContent = text;
    label.className = 'auth-strength-label ' + level;
  }

  function bindConfirmMatch() {
    var pwd = q('regPass');
    var confirm = q('regConfirm');
    if (!pwd || !confirm) return;
    confirm.addEventListener('input', function () {
      var err = q('regConfirmErr');
      if (!err) return;
      if (!confirm.value) {
        confirm.classList.remove('error'); err.textContent = ''; err.classList.remove('show'); return;
      }
      if (confirm.value === pwd.value) {
        confirm.classList.remove('error'); err.textContent = ''; err.classList.remove('show');
      } else {
        confirm.classList.add('error'); err.textContent = 'Passwords do not match'; err.classList.add('show');
      }
    });
  }

  /* ─── Forgot ────────────────────────────────────────────── */
  function mountForgot() {
    var form = q('forgotForm');
    if (form) form.addEventListener('submit', handleForgot);
    var back = q('backToLoginBtn');
    if (back) back.addEventListener('click', function () { Router.replace('auth'); });
    var backFromSuccess = q('backToLoginFromSuccess');
    if (backFromSuccess) backFromSuccess.addEventListener('click', function () { Router.replace('auth'); });
    autofocusDesktop('forgotEmail');
  }

  function handleForgot(e) {
    e.preventDefault();
    clearFormError('authFormError');
    clearFieldError('forgotEmail', 'forgotEmailErr');

    var email = val('forgotEmail').trim();
    if (!Validators.isEmail(email)) {
      setFieldError('forgotEmail', 'forgotEmailErr', 'Enter a valid email address');
      return;
    }

    if (typeof AuthService === 'undefined' || typeof AuthService.resetPassword !== 'function') {
      var missing = 'Password reset is not configured. Please contact support.';
      showFormError('authFormError', missing);
      Toast.error(missing);
      return;
    }

    var btn = q('forgotBtn');
    setBusy(btn, 'Sending…');
    showLoading('Sending reset link…');

    Promise.resolve()
      .then(function () { return AuthService.resetPassword(email); })
      .then(function (r) {
        if (r && r.error) {
          setBusyDone(btn);
          hideLoading();
          var msg = friendlyAuthError({ message: r.error });
          showFormError('authFormError', msg);
          Toast.error(msg);
          return;
        }
        setLoadingMessage('Almost there…');
        setTimeout(function () {
          hideLoading();
          var formWrap = q('forgotFormWrap');
          var success  = q('forgotSuccess');
          var backWrap = q('forgotBackWrap');
          if (formWrap) formWrap.hidden = true;
          if (backWrap) backWrap.hidden = true;
          if (success)  success.hidden = false;
        }, 400);
      })
      .catch(function (err) {
        setBusyDone(btn);
        hideLoading();
        var msg = friendlyAuthError(err);
        showFormError('authFormError', msg);
        Toast.error(msg);
      });
  }

  /* ─── Confirm ───────────────────────────────────────────── */
  function mountConfirm() {
    var back = q('backToLoginFromConfirm');
    if (back) back.addEventListener('click', function () { Router.replace('auth'); });
  }

  /* ============================================================
     EXPORT
     ============================================================ */
  V.auth = { render: render, mount: mount };

  if (window.console && console.info) {
    console.info('[auth.js] loaded — Views.auth ready');
  }

})();