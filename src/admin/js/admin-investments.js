(function () {
  'use strict';

  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    var invs = DB.investments.listAll();
    
    return `
      <div class="card">
        <div class="card-header">
          <h3><i class="fas fa-rocket"></i> All Investments <span class="badge info" style="margin-left:8px">${invs.length}</span></h3>
        </div>
        <div class="table-wrapper">
          <table>
            <thead><tr><th>User</th><th>Plan</th><th>Principal</th><th>ROI</th><th>Progress</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${invs.map(function(inv) {
                var u = DB.users.getById(inv.userId) || { name: 'Unknown' };
                var paid = (inv.days || []).filter(function(d) { return d.paid; }).length;
                var total = (inv.days || []).length;
                return `<tr>
                  <td><div class="user-cell"><div class="user-avatar-sm">${(u.name||'?').charAt(0)}</div><div class="user-meta"><div class="user-name">${esc(u.name)}</div></div></div></td>
                  <td><span class="badge gold">${inv.planName}</span></td>
                  <td>${fmtUSD(inv.principal)}</td>
                  <td>${inv.roi}%</td>
                  <td>${paid}/${total} days</td>
                  <td><span class="badge ${inv.status === 'active' ? 'success' : 'info'}">${inv.status}</span></td>
                  <td>
                    ${inv.status === 'active' ? `<button class="btn-sm btn-gold" onclick="AdminUI.forceCompleteInvestment('${inv.id}')"><i class="fas fa-check-double"></i> Complete</button>` : '—'}
                  </td>
                </tr>`;
              }).join('') || '<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--ts)">No investments yet</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  V.investments = { render: render };
})();

window.AdminUI.forceCompleteInvestment = function(id) {
  var inv = DB.investments.listAll().find(function(x){ return x.id === id; });
  if (!inv) return;
  
  var u = DB.users.getById(inv.userId);
  if (!u) return;

  var paidNow = 0;
  (inv.days || []).forEach(function(d) {
    if (!d.paid) {
      DB.wallets.credit(u.id, 'spot', 'USDT', d.amount, 'Forced completion of investment ' + inv.id, 'payout');
      d.paid = true;
      d.paidAt = Fmt.now();
      paidNow += d.amount;
    }
  });

  DB.investments.update(inv.id, { status: 'completed', days: inv.days, completedAt: Fmt.now() });
  AuditLogger.logAdminAction('force_complete_investment', u.name + ' (' + u.id + ')', inv.status, 'completed', 'Paid out ' + fmtUSD(paidNow));
  
  Toast.success('Investment completed. ' + fmtUSD(paidNow) + ' paid out.');
  AdminApp.go('admin-investments');
};