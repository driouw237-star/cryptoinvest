(function () {
  'use strict';

  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    var s = DB.settings.get();
    
    return `
      <div class="card">
        <div class="card-header"><h3><i class="fas fa-cog"></i> Platform Settings</h3></div>
        <div class="grid-2">
          <div class="form-group"><label>Platform Name</label><input type="text" id="setPlatformName" class="form-control" value="${esc(s.platformName||'')}"></div>
          <div class="form-group"><label>Support Email</label><input type="email" id="setSupportEmail" class="form-control" value="${esc(s.supportEmail||'')}"></div>
          <div class="form-group"><label>Referral Rate (%)</label><input type="number" id="setReferralRate" class="form-control" value="${((s.referralRate||0.10)*100).toFixed(0)}"></div>
          <div class="form-group"><label>Min Withdrawal ($)</label><input type="number" id="setMinWithdrawal" class="form-control" value="${s.minWithdrawal||10}"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3><i class="fas fa-toggle-on"></i> Platform Toggles</h3></div>
        <div class="profile-row">
          <span class="pr-label">Maintenance Mode</span>
          <input type="checkbox" id="setMaintenance" ${s.maintenanceMode ? 'checked' : ''}>
        </div>
        <div class="profile-row">
          <span class="pr-label">Registration Enabled</span>
          <input type="checkbox" id="setRegistration" ${s.registrationEnabled ? 'checked' : ''}>
        </div>
        <div class="profile-row">
          <span class="pr-label">Deposits Enabled</span>
          <input type="checkbox" id="setDeposits" ${s.depositsEnabled ? 'checked' : ''}>
        </div>
        <div class="profile-row">
          <span class="pr-label">Withdrawals Enabled</span>
          <input type="checkbox" id="setWithdrawals" ${s.withdrawalsEnabled ? 'checked' : ''}>
        </div>
      </div>

      <button class="btn btn-gold" style="max-width:300px" onclick="AdminUI.savePlatformSettings()"><i class="fas fa-save"></i> Save All Settings</button>
    `;
  }

  V.settings = { render: render };
})();

window.AdminUI.savePlatformSettings = function() {
  var s = DB.settings.get();
  s.platformName = document.getElementById('setPlatformName').value;
  s.supportEmail = document.getElementById('setSupportEmail').value;
  s.referralRate = parseFloat(document.getElementById('setReferralRate').value) / 100;
  s.minWithdrawal = parseFloat(document.getElementById('setMinWithdrawal').value);
  s.maintenanceMode = document.getElementById('setMaintenance').checked;
  s.registrationEnabled = document.getElementById('setRegistration').checked;
  s.depositsEnabled = document.getElementById('setDeposits').checked;
  s.withdrawalsEnabled = document.getElementById('setWithdrawals').checked;

  DB.settings.update(s);
  AuditLogger.logAdminAction('update_settings', 'Platform Settings', '-', 'Settings updated', 'Multiple settings changed');
  Toast.success('Settings saved successfully');
};