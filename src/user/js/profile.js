/* ============================================================
   USER VIEW — PROFILE
   ------------------------------------------------------------
   Dual-mode: works against DB_LOCAL (localStorage) and
   DB_SUPABASE (cache-first adapter). Loaded as a classic script
   — no import/export.
   ============================================================ */

(function () {
  'use strict';

  var V = window.Views = window.Views || {};

  function user() { return App.getCurrentUser(); }
  function capFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  function kycBadgeClass(status) {
    if (status === 'Verified') return 'success';
    if (status === 'Pending')  return 'warn';
    if (status === 'Rejected') return 'error';
    return 'neutral';
  }

  /* ---------------- header ---------------- */
  function headerCard(u) {
    return ''
      + '<div class="profile-section">'
      +   '<div style="display:flex;align-items:center;gap:16px">'
      +     '<div class="avatar" style="width:64px;height:64px;font-size:22px">'
      +       esc((u.name || '?').charAt(0)) + '</div>'
      +     '<div>'
      +       '<div style="font-size:18px;font-weight:800">' + esc(u.name) + '</div>'
      +       '<div style="font-size:12px;color:var(--ts);font-weight:600">' + esc(u.email) + '</div>'
      +       '<div style="font-size:11px;color:var(--tt);margin-top:2px">'
      +         'Joined ' + esc(u.joinDate || '—') + ' • Federal Code: ' + esc(u.federalCode || '—') + '</div>'
      +     '</div>'
      +   '</div>'
      + '</div>';
  }

  /* ---------------- referral ---------------- */
  function referralCard(u) {
    var totalReferrals = Array.isArray(u.referrals) ? u.referrals.length : 0;
    var commission = Number(u.referralCommission) || 0;
    return ''
      + '<div class="profile-section" style="background:linear-gradient(135deg,'
      +     'rgba(232,176,75,.1),rgba(255,255,255,.7));border:2px solid var(--gold)">'
      +   '<h3><i class="fas fa-gift" style="color:var(--gold)"></i> Referral Program</h3>'
      +   '<p style="font-size:12px;color:var(--ts);font-weight:600;margin-bottom:12px">'
      +     'Earn 10% commission when your referrals make their first investment.</p>'
      +   '<div style="background:#fff;padding:12px;border-radius:10px;'
      +       'border:1px dashed var(--gold);margin-bottom:10px">'
      +     '<div style="font-size:10px;font-weight:800;color:var(--ts);'
      +         'text-transform:uppercase;letter-spacing:.5px;margin-bottom:2px">Your Code</div>'
      +     '<div style="font-family:\'Courier New\',monospace;font-size:18px;'
      +         'font-weight:900;color:var(--primary);letter-spacing:2px">'
      +       esc(u.referralCode || '—') + '</div>'
      +   '</div>'
      +   '<div class="grid-2">'
      +     '<button class="btn btn-secondary" type="button" id="copyRefBtn" '
      +       'style="padding:10px;font-size:12px">'
      +       '<i class="fas fa-copy"></i> Copy Code</button>'
      +     '<button class="btn btn-primary" type="button" data-nav="referral" '
      +       'style="padding:10px;font-size:12px">'
      +       '<i class="fas fa-arrow-right"></i> View Program</button>'
      +   '</div>'
      +   '<div class="profile-row mt-16">'
      +     '<span class="pr-label">Total Referrals</span>'
      +     '<span class="pr-value">' + totalReferrals + '</span>'
      +   '</div>'
      +   '<div class="profile-row">'
      +     '<span class="pr-label">Commission Earned</span>'
      +     '<span class="pr-value pos">' + fmtUSD(commission) + '</span>'
      +   '</div>'
      + '</div>';
  }

  /* ---------------- identity ---------------- */
  function identityCard(u) {
    return ''
      + '<div class="profile-section">'
      +   '<h3><i class="fas fa-id-card"></i> Identity Verification</h3>'
      +   '<div class="profile-row">'
      +     '<span class="pr-label">Status</span>'
      +     '<span class="badge ' + kycBadgeClass(u.kycStatus) + '">'
      +       esc(u.kycStatus || 'Unverified') + '</span>'
      +   '</div>'
      +   (u.kycStatus !== 'Verified'
          ? '<button class="btn btn-primary mt-16" type="button" id="kycVerifyBtn">'
            + 'Verify Now</button>'
          : '')
      + '</div>';
  }

  /* ---------------- security ---------------- */
  function securityCard(u) {
    var twoFA = !!u.twoFactorEnabled;
    return ''
      + '<div class="profile-section">'
      +   '<h3><i class="fas fa-shield-alt"></i> Security</h3>'
      +   '<div class="profile-row">'
      +     '<span class="pr-label">Two-Factor Auth</span>'
      +     '<div style="display:flex;align-items:center;gap:12px">'
      +       '<span class="badge ' + (twoFA ? 'success' : 'error') + '">'
      +         (twoFA ? 'Enabled' : 'Disabled') + '</span>'
      +       '<div id="toggle2FABtn" style="width:44px;height:24px;'
      +           'background:' + (twoFA ? 'var(--success)' : 'var(--gm)') + ';'
      +           'border-radius:999px;position:relative;cursor:pointer;transition:.2s">'
      +         '<div style="position:absolute;top:2px;left:' + (twoFA ? '22px' : '2px') + ';'
      +             'width:20px;height:20px;background:#fff;border-radius:50%;'
      +             'transition:.2s;box-shadow:0 1px 3px rgba(0,0,0,.2)"></div>'
      +       '</div>'
      +     '</div>'
      +   '</div>'
      +   '<div class="profile-row">'
      +     '<span class="pr-label">Anti-Phishing Code</span>'
      +     '<span class="pr-value">' + esc(u.antiPhishingCode || 'Not Set') + '</span>'
      +   '</div>'
      +   '<button class="btn btn-secondary mt-16" type="button" id="setPhishingBtn">'
      +     'Set Anti-Phishing Code</button>'
      +   '<div class="profile-row mt-16">'
      +     '<span class="pr-label">Withdrawal Whitelist</span>'
      +     '<span class="pr-value">' + (Array.isArray(u.withdrawalWhitelist) ? u.withdrawalWhitelist.length : 0) + ' addresses</span>'
      +   '</div>'
      +   '<div class="profile-row">'
      +     '<span class="pr-label">Recognized Devices</span>'
      +     '<span class="pr-value">' + (Array.isArray(u.devices) ? u.devices.length : 0) + '</span>'
      +   '</div>'
      +   '<button class="btn btn-secondary mt-16" type="button" id="manageDevicesBtn">'
      +     'Manage Devices</button>'
      +   '<button class="btn btn-secondary mt-16" type="button" id="loginHistoryBtn">'
      +     'View Login History</button>'
      + '</div>';
  }

  /* ---------------- payment methods ---------------- */
  function paymentCard(u) {
    var banks = Array.isArray(u.bankAccounts) ? u.bankAccounts : [];
    var cards = Array.isArray(u.creditCards)  ? u.creditCards  : [];
    var bankRows = banks.map(function (b) {
      return ''
        + '<div class="profile-row">'
        +   '<span class="pr-label">' + esc(b.bank) + ' ••••' + esc(b.last4) + '</span>'
        +   '<button class="wr-btn" type="button" data-remove-bank="' + esc(String(b.id)) + '">Remove</button>'
        + '</div>';
    }).join('');
    var cardRows = cards.map(function (c) {
      return ''
        + '<div class="profile-row">'
        +   '<span class="pr-label">' + esc(c.brand) + ' ••••' + esc(c.last4)
        +     ' (' + esc(c.exp) + ')</span>'
        +   '<button class="wr-btn" type="button" data-remove-card="' + esc(String(c.id)) + '">Remove</button>'
        + '</div>';
    }).join('');

    return ''
      + '<div class="profile-section">'
      +   '<h3><i class="fas fa-credit-card"></i> Payment Methods</h3>'
      +   (bankRows || '<div style="font-size:12px;color:var(--ts);padding:8px 0">No bank accounts</div>')
      +   (cardRows || '<div style="font-size:12px;color:var(--ts);padding:8px 0">No cards</div>')
      +   '<button class="btn btn-primary mt-16" type="button" id="addPaymentBtn">'
      +     'Add Payment Method</button>'
      + '</div>';
  }

  /* ---------------- help ---------------- */
  function helpCard() {
    return ''
      + '<div class="profile-section">'
      +   '<h3><i class="fas fa-headset"></i> Need Help?</h3>'
      +   '<button class="btn btn-primary" type="button" data-nav="support">'
      +     '<i class="fas fa-robot"></i> Chat with AI Support</button>'
      +   '<button class="btn btn-secondary mt-16" type="button" id="logoutBtn">'
      +     '<i class="fas fa-right-from-bracket"></i> Log Out</button>'
      + '</div>';
  }

  /* ---------------- view module ---------------- */
  function render() {
    var u = user();
    if (!u) return '';
    return headerCard(u)
      + referralCard(u)
      + identityCard(u)
      + securityCard(u)
      + paymentCard(u)
      + helpCard();
  }

  function mount() {
    var u = user();
    if (!u) return;

    Utils.qsa('[data-nav]').forEach(function (el) {
      el.addEventListener('click', function () { App.go(el.dataset.nav); });
    });

    var copyRef = document.getElementById('copyRefBtn');
    if (copyRef) copyRef.addEventListener('click', function () {
      copyToClipboard(u.referralCode || '');
    });

    var kycVerify = document.getElementById('kycVerifyBtn');
    if (kycVerify) kycVerify.addEventListener('click', openKycModal);

    var toggle2FA = document.getElementById('toggle2FABtn');
    if (toggle2FA) toggle2FA.addEventListener('click', open2FAModal);

    var setPhishing = document.getElementById('setPhishingBtn');
    if (setPhishing) setPhishing.addEventListener('click', openPhishingModal);

    var manageDevices = document.getElementById('manageDevicesBtn');
    if (manageDevices) manageDevices.addEventListener('click', openDevicesModal);

    var loginHistory = document.getElementById('loginHistoryBtn');
    if (loginHistory) loginHistory.addEventListener('click', openLoginHistoryModal);

    var addPayment = document.getElementById('addPaymentBtn');
    if (addPayment) addPayment.addEventListener('click', openAddPaymentModal);

    Utils.qsa('[data-remove-bank]').forEach(function (btn) {
      btn.addEventListener('click', function () { removeBank(btn.dataset.removeBank); });
    });
    Utils.qsa('[data-remove-card]').forEach(function (btn) {
      btn.addEventListener('click', function () { removeCard(btn.dataset.removeCard); });
    });

    var logout = document.getElementById('logoutBtn');
    if (logout) logout.addEventListener('click', function () { App.openLogoutModal(); });
  }

  function unmount() { /* no subscriptions */ }

  /* ---------------- 2FA ---------------- */
  function open2FAModal() {
    var u = user();
    if (!u) return;
    var enabled = !!u.twoFactorEnabled;
    if (!enabled) {
      Modal.open(
        '<h2>Enable 2FA</h2>'
        + '<p class="sub">Scan this QR with Google Authenticator</p>'
        + '<div style="text-align:center;padding:20px;background:var(--platinum-light);'
        +     'border-radius:16px;margin-bottom:16px">'
        +   '<i class="fas fa-qrcode" style="font-size:120px;color:var(--tp)"></i>'
        + '</div>'
        + '<div class="form-group"><label>Enter 6-digit code</label>'
        +   '<input type="text" class="form-control" id="otpCode" placeholder="000000" maxlength="6"></div>'
        + '<button class="btn btn-primary" type="button" id="confirm2FABtn">Enable 2FA</button>'
      );
    } else {
      Modal.open(
        '<h2>Disable 2FA</h2>'
        + '<div class="form-group"><label>Enter 6-digit code</label>'
        +   '<input type="text" class="form-control" id="otpCode" placeholder="000000" maxlength="6"></div>'
        + '<button class="btn btn-danger" type="button" id="confirm2FABtn">Disable 2FA</button>'
      );
    }
    var btn = document.getElementById('confirm2FABtn');
    if (btn) btn.addEventListener('click', confirm2FA);
  }

  function confirm2FA() {
    var code = ((document.getElementById('otpCode') || {}).value || '').trim();
    if (code.length !== 6) { Toast.error('Enter a 6-digit code'); return; }
    var u = user();
    if (!u) return;
    DB.users.update(u.id, { twoFactorEnabled: !u.twoFactorEnabled });
    Modal.close();
    Toast.success(u.twoFactorEnabled ? '2FA disabled' : '2FA enabled');
    Router.replace('profile');
  }

  /* ---------------- anti-phishing ---------------- */
  function openPhishingModal() {
    var u = user();
    if (!u) return;
    Modal.open(
      '<h2>Anti-Phishing Code</h2>'
      + '<p class="sub">Set a custom code to verify official emails</p>'
      + '<div class="form-group">'
      +   '<input type="text" class="form-control" id="phishInput" '
      +     'value="' + esc(u.antiPhishingCode || '') + '" placeholder="Your code">'
      + '</div>'
      + '<button class="btn btn-primary" type="button" id="savePhishBtn">Save Code</button>'
    );
    var btn = document.getElementById('savePhishBtn');
    if (btn) btn.addEventListener('click', function () {
      var val = ((document.getElementById('phishInput') || {}).value || '').trim();
      DB.users.update(u.id, { antiPhishingCode: val });
      Modal.close();
      Toast.success('Anti-phishing code updated');
      Router.replace('profile');
    });
  }

  /* ---------------- devices ---------------- */
  function openDevicesModal() {
    var u = user();
    if (!u) return;
    var devices = Array.isArray(u.devices) ? u.devices : [];
    var body = devices.length === 0
      ? '<div class="empty"><p>No recognized devices</p></div>'
      : devices.map(function (d) {
          return ''
            + '<div class="wallet-row">'
            +   '<div class="wr-info">'
            +     '<div class="wr-name">' + esc(d.name) + '</div>'
            +     '<div class="wr-bal">' + esc(d.ip) + ' • ' + esc(d.location) + ' • ' + esc(d.last) + '</div>'
            +   '</div>'
            +   '<button class="wr-btn" type="button" data-remove-device="' + esc(String(d.id)) + '">Remove</button>'
            + '</div>';
        }).join('');
    Modal.open('<h2>Recognized Devices</h2>' + body);
    Utils.qsa('[data-remove-device]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.dataset.removeDevice;
        var current = user();
        var filtered = (current.devices || []).filter(function (d) { return String(d.id) !== id; });
        DB.users.update(current.id, { devices: filtered });
        Modal.close();
        Toast.success('Device removed');
        Router.replace('profile');
      });
    });
  }

  /* ---------------- login history ---------------- */
  function openLoginHistoryModal() {
    var u = user();
    if (!u) return;
    var rows = Array.isArray(u.loginHistory) ? u.loginHistory : [];
    var tableRows = rows.length === 0
      ? '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--ts)">No login history</td></tr>'
      : rows.map(function (l) {
          return ''
            + '<tr>'
            +   '<td>' + esc(l.date) + '</td>'
            +   '<td>' + esc(l.ip) + '</td>'
            +   '<td>' + esc(l.loc) + '</td>'
            +   '<td>' + esc(l.device) + '</td>'
            +   '<td><span class="badge ' + (l.status === 'Success' ? 'success' : 'error') + '">'
            +     esc(l.status) + '</span></td>'
            + '</tr>';
        }).join('');

    Modal.open(
      '<h2>Login History</h2>'
      + '<div class="tbl-wrap"><table class="tbl">'
      +   '<thead><tr><th>Date</th><th>IP</th><th>Location</th><th>Device</th><th>Status</th></tr></thead>'
      +   '<tbody>' + tableRows + '</tbody>'
      + '</table></div>',
      { size: 'wide' }
    );
  }

  /* ---------------- payment methods (add/remove) ---------------- */
  function openAddPaymentModal() {
    Modal.open(
      '<h2>Add Payment Method</h2>'
      + '<div class="form-group"><label>Type</label>'
      +   '<select class="form-control" id="pmType">'
      +     '<option value="bank">Bank Account</option>'
      +     '<option value="card">Credit Card</option>'
      +   '</select>'
      + '</div>'
      + '<div class="form-group"><label>Bank Name / Card Brand</label>'
      +   '<input type="text" class="form-control" id="pmName" placeholder="Chase, Visa...">'
      + '</div>'
      + '<div class="form-group"><label>Account / Card Number</label>'
      +   '<input type="text" class="form-control" id="pmNumber" placeholder="1234 5678 9012 3456">'
      + '</div>'
      + '<button class="btn btn-primary" type="button" id="savePaymentBtn">Add Method</button>'
    );
    var btn = document.getElementById('savePaymentBtn');
    if (btn) btn.addEventListener('click', savePayment);
  }

  function savePayment() {
    var u = user();
    if (!u) return;
    var type = (document.getElementById('pmType') || {}).value;
    var name = ((document.getElementById('pmName') || {}).value || '').trim();
    var num  = ((document.getElementById('pmNumber') || {}).value || '').replace(/\s/g, '').trim();
    if (!name || !num) { Toast.error('Fill all fields'); return; }
    var last4 = num.slice(-4);

    if (type === 'bank') {
      var banks = (u.bankAccounts || []).slice();
      banks.push({ id: Date.now(), bank: name, last4: last4, holder: u.name });
      DB.users.update(u.id, { bankAccounts: banks });
    } else {
      var cards = (u.creditCards || []).slice();
      cards.push({ id: Date.now(), brand: name, last4: last4, exp: '12/28' });
      DB.users.update(u.id, { creditCards: cards });
    }
    Modal.close();
    Toast.success('Payment method added');
    Router.replace('profile');
  }

  function removeBank(bankId) {
    var u = user();
    if (!u) return;
    var filtered = (u.bankAccounts || []).filter(function (b) { return String(b.id) !== String(bankId); });
    DB.users.update(u.id, { bankAccounts: filtered });
    Toast.info('Bank removed');
    Router.replace('profile');
  }
  function removeCard(cardId) {
    var u = user();
    if (!u) return;
    var filtered = (u.creditCards || []).filter(function (c) { return String(c.id) !== String(cardId); });
    DB.users.update(u.id, { creditCards: filtered });
    Toast.info('Card removed');
    Router.replace('profile');
  }

  /* ---------------- KYC (dual-mode) ----------------
     Local mode: sets status to Pending (as before).
     Supabase mode: DB.kyc.submit(file, docType) → user-submit-kyc EF.
     The EF uploads to Storage + flips user.kyc_status to pending.
     After success we refresh the cache and re-render.
  ------------------------------------------------ */
  function openKycModal() {
    Modal.open(
      '<h2>Identity Verification</h2>'
      + '<p class="sub">Complete KYC to unlock full access</p>'
      + '<div class="form-group"><label>Country</label>'
      +   '<select class="form-control" id="kycCountry">'
      +     '<option>United States</option>'
      +     '<option>United Kingdom</option>'
      +     '<option>Canada</option>'
      +   '</select>'
      + '</div>'
      + '<div class="form-group"><label>Document Type</label>'
      +   '<select class="form-control" id="kycDocType">'
      +     '<option value="government_id">Government ID</option>'
      +     '<option value="passport">Passport</option>'
      +     '<option value="drivers_license">Driver\u2019s License</option>'
      +   '</select>'
      + '</div>'
      + '<div class="form-group"><label>Upload Document (JPG / PNG / PDF)</label>'
      +   '<input type="file" class="form-control" id="kycFile" '
      +     'accept="image/jpeg,image/png,image/webp,application/pdf">'
      + '</div>'
      + '<button class="btn btn-primary" type="button" id="submitKycBtn">Submit for Review</button>'
    );

    var btn = document.getElementById('submitKycBtn');
    if (!btn) return;

    btn.addEventListener('click', function () {
      var u = user();
      if (!u) return;
      var docType = (document.getElementById('kycDocType') || {}).value || 'government_id';
      var fileInput = document.getElementById('kycFile');
      var file = fileInput && fileInput.files && fileInput.files[0];

      /* ── LOCAL MODE — no file needed ───────────────────── */
      if (window.APP_CONFIG.MODE !== 'supabase') {
        DB.users.update(u.id, { kycStatus: 'Pending' });
        if (DB.admin && DB.admin.kycQueue && DB.admin.kycQueue.add) {
          DB.admin.kycQueue.add({ userId: u.id, userName: u.name, userEmail: u.email });
        }
        Modal.close();
        Toast.success('Verification submitted. May take up to 24 hours.');
        Router.replace('profile');
        return;
      }

      /* ── SUPABASE MODE — upload via EF ─────────────────── */
      if (!file) { Toast.error('Please select a file'); return; }
      if (file.size > 10 * 1024 * 1024) { Toast.error('File too large (max 10 MB)'); return; }

      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span>Uploading...';

      DB.kyc.submit(file, docType)
        .then(function () {
          Modal.close();
          Toast.success('KYC submitted. Under review.');
          return DB._hydrate();
        })
        .then(function () { Router.replace('profile'); })
        .catch(function (err) {
          console.error('[KYC]', err);
          Toast.error(err.message || 'Upload failed');
          btn.disabled = false;
          btn.textContent = 'Submit for Review';
        });
    });
  }

  /* ---------------- clipboard ---------------- */
  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(function () { Toast.success('Copied'); })
        .catch(function () { Toast.info(text); });
    } else {
      Toast.info(text);
    }
  }

  V.profile = { render: render, mount: mount, unmount: unmount };

})();