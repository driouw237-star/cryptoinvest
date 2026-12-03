/* ============================================================
   USER VIEW — WITHDRAW
   ------------------------------------------------------------
   Dual-mode: DB.withdrawal.request() routes to the EF in
   Supabase mode, or the legacy debit+queue in local mode.
   Loaded as a classic script — no import/export.
   ============================================================ */

(function () {
  'use strict';

  var V = window.Views = window.Views || {};

  function user() { return App.getCurrentUser(); }

  function findMethod(id) {
    var methods = window.WITHDRAW_METHODS || [];
    for (var i = 0; i < methods.length; i++) if (methods[i].id === id) return methods[i];
    return null;
  }

  /* ---------------- step 1: method grid ---------------- */
  function renderMethodGrid() {
    var sel = App.getViewState('withdrawMethod');
    var methods = window.WITHDRAW_METHODS || [];
    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Select Withdrawal Method</h3></div>'
      +   '<div class="method-grid">'
      +     methods.map(function (m) {
            var selected = m.id === sel;
            return ''
              + '<div class="method-card ' + (selected ? 'selected' : '') + '" '
              +     'data-wd-method="' + esc(m.id) + '">'
              +   '<div class="method-icon" style="background:' + esc(m.color) + '">'
              +     '<i class="fas ' + esc(m.icon) + '"></i></div>'
              +   '<div class="method-name">' + esc(m.name) + '</div>'
              +   '<div class="method-meta">Min ' + fmtUSD(m.min) + ' • Fee ' + esc(m.fee) + '</div>'
              +   '<div class="method-meta">' + esc(m.time) + '</div>'
              + '</div>';
          }).join('')
      +   '</div>'
      + '</div>';
  }

  /* ---------------- step 2: form ---------------- */
  function renderWithdrawForm(method, u) {
    var isCrypto = method.type === 'crypto';
    var availableUSDT = (u.wallets && u.wallets.spot && u.wallets.spot.USDT) || 0;
    var availableAsset = isCrypto
      ? ((u.wallets && u.wallets.spot && u.wallets.spot[App.getViewState('withdrawAsset') || 'BTC']) || 0)
      : availableUSDT;

    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Withdraw via ' + esc(method.name) + '</h3></div>'

      +   (isCrypto
            ? '<div class="grid-2">'
              +   '<div class="form-group"><label>Asset</label>'
              +     '<select class="form-control" id="wdAssetSel">'
              +       ['BTC','ETH','USDT','SOL','BNB','XRP','DOGE'].map(function (a) {
                        var sel = (App.getViewState('withdrawAsset') || 'BTC') === a;
                        return '<option ' + (sel ? 'selected' : '') + '>' + a + '</option>';
                      }).join('')
              +     '</select>'
              +   '</div>'
              +   '<div class="form-group"><label>Network</label>'
              +     '<select class="form-control" id="wdNetSel">'
              +       '<option>Mainnet</option><option>ERC20</option><option>TRC20</option><option>BEP20</option>'
              +     '</select>'
              +   '</div>'
              + '</div>'
            : '')

      +   '<div class="profile-row"><span class="pr-label">Minimum Withdrawal</span>'
      +     '<span class="pr-value">' + fmtUSD(method.min) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Network Fee</span>'
      +     '<span class="pr-value">' + esc(method.fee) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Available</span>'
      +     '<span class="pr-value">' + (isCrypto ? availableAsset : availableUSDT) + ' '
      +       (isCrypto ? (App.getViewState('withdrawAsset') || 'BTC') : 'USDT') + '</span></div>'

      +   '<div class="form-group mt-16">'
      +     '<label>Destination ' + (isCrypto ? 'Address' : 'Account') + '</label>'
      +     '<input type="text" class="form-control" id="wdDest" '
      +       'placeholder="' + (isCrypto ? 'Wallet address' : 'Account number / email / handle') + '">'
      +   '</div>'
      +   '<div class="form-group">'
      +     '<label>Amount' + (isCrypto ? '' : ' (USD)') + '</label>'
      +     '<input type="number" class="form-control" id="wdAmount" placeholder="0.00" step="any">'
      +   '</div>'

      +   '<button class="btn btn-primary mt-16" type="button" id="confirmWithdrawBtn">'
      +     'Submit Withdrawal</button>'
      +   '<button class="btn btn-secondary mt-16" type="button" id="backToMethodsBtn">'
      +     '<i class="fas fa-arrow-left"></i> Back</button>'
      + '</div>';
  }

  /* ---------------- view ---------------- */
  function render() {
    var u = user();
    if (!u) return '';

    /* KYC gate (Supabase mode only — local mode has no strict gating) */
    if (window.APP_CONFIG.MODE === 'supabase' && u.kycStatus !== 'Verified') {
      return ''
        + '<div class="card"><div class="empty">'
        +   '<i class="fas fa-lock" style="color:var(--warn)"></i>'
        +   '<h3>KYC Required</h3>'
        +   '<p>You must verify your identity before withdrawing funds.</p>'
        +   '<button class="btn btn-primary mt-16" onclick="App.go(\'profile\')">Go to Profile</button>'
        + '</div></div>';
    }

    var current = Router.current();
    var step = (current.params && current.params.step) || 'method';

    if (step === 'detail') {
      var methodId = App.getViewState('withdrawMethod');
      var method = methodId ? findMethod(methodId) : null;
      if (!method) {
        return '<div class="empty"><p>Select a withdrawal method first</p>'
          + '<button class="btn btn-primary mt-16" data-back-btn>Back</button></div>';
      }
      return renderWithdrawForm(method, u);
    }

    return ''
      + '<div class="warn-box"><i class="fas fa-triangle-exclamation"></i><span>'
      +   '<strong>Important:</strong> Withdrawals are processed within 1\u20132 business days. '
      +   'Double-check the destination \u2014 crypto transfers are irreversible.'
      + '</span></div>'
      + renderMethodGrid();
  }

  function mount() {
    Utils.qsa('[data-wd-method]').forEach(function (card) {
      card.addEventListener('click', function () {
        App.setViewState('withdrawMethod', card.dataset.wdMethod);
        Router.go('withdraw-detail', { step: 'detail' });
      });
    });

    Utils.qsa('[data-back-btn]').forEach(function (btn) {
      btn.addEventListener('click', function () { Router.back('withdraw'); });
    });
    var backBtn = document.getElementById('backToMethodsBtn');
    if (backBtn) backBtn.addEventListener('click', function () {
      App.setViewState('withdrawMethod', null);
      Router.replace('withdraw');
    });

    /* Asset selector on crypto form */
    var assetSel = document.getElementById('wdAssetSel');
    if (assetSel) assetSel.addEventListener('change', function (e) {
      App.setViewState('withdrawAsset', e.target.value);
      Router.replace('withdraw-detail', { step: 'detail' });
    });

    /* Submit */
    var confirmBtn = document.getElementById('confirmWithdrawBtn');
    if (confirmBtn) confirmBtn.addEventListener('click', submitWithdrawal);
  }

  function unmount() { /* no subscriptions */ }

  /* ---------------- submit ---------------- */
  function submitWithdrawal() {
    var u = user();
    if (!u) return;

    var methodId = App.getViewState('withdrawMethod');
    var method = methodId ? findMethod(methodId) : null;
    if (!method) { Toast.error('Select a method first'); return; }

    var isCrypto = method.type === 'crypto';
    var asset = isCrypto ? (App.getViewState('withdrawAsset') || 'BTC') : 'USDT';
    var dest = ((document.getElementById('wdDest') || {}).value || '').trim();
    var amt  = parseFloat((document.getElementById('wdAmount') || {}).value);

    /* Validate */
    if (!dest) { Toast.error('Enter a destination'); return; }
    if (!amt || amt <= 0) { Toast.error('Enter a valid amount'); return; }
    if (amt < method.min) { Toast.error('Minimum is ' + fmtUSD(method.min)); return; }
    if (isCrypto) {
      var v = Validators.validateCryptoAddress(dest);
      if (!v.ok) { Toast.error(v.error); return; }
    }

    var have = (u.wallets.spot && u.wallets.spot[asset]) || 0;
    if (amt > have) { Toast.error('Insufficient ' + asset + ' balance'); return; }

    /* Disable button while processing */
    var btn = document.getElementById('confirmWithdrawBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>Processing...';

    var payload = {
      method: methodId,
      destination: isCrypto
        ? { address: dest, network: (document.getElementById('wdNetSel') || {}).value || 'mainnet' }
        : { account: dest },
      amount: amt,
      currency: asset
    };

    /* DB.withdrawal.request() is defined in db-supabase.js (batch 3) and
       db-local.js (batch 2 rename). It returns a Promise in Supabase mode
       and a synchronous value in local mode — Promise.resolve() normalizes. */
    Promise.resolve(DB.withdrawal.request(payload))
      .then(function () {
        Toast.success('Withdrawal requested. Awaiting admin approval.');
        App.setViewState('withdrawMethod', null);
        return window.APP_CONFIG.MODE === 'supabase' ? DB._hydrate() : null;
      })
      .then(function () {
        Router.replace('withdraw');
      })
      .catch(function (err) {
        console.error('[withdraw]', err);
        Toast.error(err.message || 'Withdrawal failed');
        btn.disabled = false;
        btn.textContent = 'Submit Withdrawal';
      });
  }

  V.withdraw = { render: render, mount: mount, unmount: unmount };

})();