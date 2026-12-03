(function () {
  'use strict';

  var V = window.AdminViews = window.AdminViews || {};

  function render(params) {
    var u = DB.users.getById(params.id);
    if (!u) return '<div class="empty"><p>User not found</p></div>';

    var bal = Models.getTotalBalance(u);
    var statusClass = u.status === 'Active' ? 'success' : u.status === 'Suspended' ? 'warn' : 'error';

    return `
      <div class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:12px">
            <button class="btn btn-secondary btn-sm" onclick="AdminApp.go('admin-users')"><i class="fas fa-arrow-left"></i></button>
            <h3><i class="fas fa-user"></i> ${esc(u.name)}</h3>
          </div>
          <span class="badge ${statusClass}">${u.status}</span>
        </div>
        
        <div class="grid-2">
          <div class="profile-section">
            <h3>Profile Details</h3>
            <div class="profile-row"><span class="pr-label">Email</span><span class="pr-value">${esc(u.email)}</span></div>
            <div class="profile-row"><span class="pr-label">Phone</span><span class="pr-value">${esc(u.phone||'—')}</span></div>
            <div class="profile-row"><span class="pr-label">Joined</span><span class="pr-value">${u.joinDate}</span></div>
            <div class="profile-row"><span class="pr-label">User ID</span><span class="pr-value" style="font-family:monospace">${u.id}</span></div>
            <div class="profile-row"><span class="pr-label">KYC Status</span><span class="pr-value">${u.kycStatus}</span></div>
            <div class="profile-row"><span class="pr-label">Referral Code</span><span class="pr-value">${u.referralCode}</span></div>
            <div class="profile-row"><span class="pr-label">Total Balance</span><span class="pr-value" style="font-size:16px;font-weight:900">${fmtUSD(bal)}</span></div>
          </div>
          
          <div class="profile-section">
            <h3>Quick Actions</h3>
            <div style="display:flex;flex-direction:column;gap:8px">
              <button class="btn btn-gold" onclick="AdminUI.openAdjustBalance('${u.id}')"><i class="fas fa-plus-circle"></i> Adjust Balance</button>
              <button class="btn btn-secondary" onclick="AdminUI.openChangeStatus('${u.id}')"><i class="fas fa-user-slash"></i> Change Status</button>
              <button class="btn btn-secondary" onclick="AdminUI.openResetPassword('${u.id}')"><i class="fas fa-key"></i> Reset Password</button>
              <button class="btn btn-danger" onclick="AdminUI.openDeleteUser('${u.id}')"><i class="fas fa-trash"></i> Delete User</button>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3>Wallet Balances</h3></div>
        <div class="grid-4">
          ${['spot','funding','futures','earn','margin'].map(function(w) {
            return `<div class="stat-card" style="padding:16px;box-shadow:none;border:1px solid var(--gm)">
              <div class="stat-label">${w.charAt(0).toUpperCase() + w.slice(1)}</div>
              <div class="stat-value" style="font-size:18px">${fmtUSD(Models.calcWalletUSD(u, w))}</div>
            </div>`;
          }).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3>Recent Transactions</h3></div>
        <div class="table-wrapper">
          <table>
            <thead><tr><th>Type</th><th>Asset</th><th>Amount</th><th>Value</th><th>Date</th></tr></thead>
            <tbody>
              ${(u.transactions||[]).slice(0, 10).map(function(t) {
                return `<tr>
                  <td><span class="badge ${t.type === 'deposit' ? 'success' : t.type === 'withdrawal' ? 'error' : 'info'}">${t.type}</span></td>
                  <td>${t.asset}</td>
                  <td class="${t.amount > 0 ? 'pos' : 'neg'}">${t.amount > 0 ? '+' : ''}${t.amount}</td>
                  <td>${fmtUSD(t.value)}</td>
                  <td>${t.date}</td>
                </tr>`;
              }).join('') || '<tr><td colspan="5" style="text-align:center;padding:20px">No transactions</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  V.userDetail = { render: render };
})();