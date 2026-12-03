(function () {
  'use strict';

  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    var queue = DB.admin.withdrawalQueue.list();
    var pending = queue.filter(function(w) { return w.status === 'Pending'; });
    var processed = queue.filter(function(w) { return w.status !== 'Pending'; });

    return `
      <div class="card">
        <div class="card-header"><h3><i class="fas fa-clock"></i> Pending Withdrawals <span class="badge warn" style="margin-left:8px">${pending.length}</span></h3></div>
        ${pending.map(function(w) {
          return `<div class="audit-row">
            <div class="audit-icon" style="background:rgba(217,119,6,.1);color:var(--warn)"><i class="fas fa-arrow-up"></i></div>
            <div class="audit-content">
              <div class="audit-title">${esc(w.userName)} — ${fmtUSD(w.amount)}</div>
              <div class="audit-desc">${w.asset} via ${w.method} · ${w.date}</div>
            </div>
            <div class="audit-actions" style="display:flex;gap:8px">
              <button class="btn-sm btn-success" onclick="AdminUI.approveWithdrawal('${w.id}')">Approve</button>
              <button class="btn-sm btn-danger" onclick="AdminUI.rejectWithdrawal('${w.id}')">Reject</button>
            </div>
          </div>`;
        }).join('') || '<div class="empty"><i class="fas fa-check-circle" style="color:var(--success)"></i><p>No pending withdrawals</p></div>'}
      </div>

      <div class="card">
        <div class="card-header"><h3><i class="fas fa-history"></i> Processed Withdrawals</h3></div>
        <div class="table-wrapper">
          <table>
            <thead><tr><th>User</th><th>Amount</th><th>Asset</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              ${processed.map(function(w) {
                return `<tr>
                  <td>${esc(w.userName)}</td>
                  <td>${fmtUSD(w.amount)}</td>
                  <td>${w.asset}</td>
                  <td><span class="badge ${w.status === 'Approved' ? 'success' : 'error'}">${w.status}</span></td>
                  <td>${w.date}</td>
                </tr>`;
              }).join('') || '<tr><td colspan="5" style="text-align:center;padding:20px">No processed withdrawals</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  V.withdrawals = { render: render };
})();