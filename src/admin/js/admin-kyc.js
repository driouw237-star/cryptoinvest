(function () {
  'use strict';

  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    var queue = DB.admin.kycQueue.list();
    var pending = queue.filter(function(k) { return k.status === 'Pending'; });
    var processed = queue.filter(function(k) { return k.status !== 'Pending'; });

    return `
      <div class="card">
        <div class="card-header"><h3><i class="fas fa-id-card"></i> Pending KYC Reviews <span class="badge warn" style="margin-left:8px">${pending.length}</span></h3></div>
        ${pending.map(function(k) {
          return `<div class="audit-row">
            <div class="audit-icon" style="background:rgba(217,119,6,.1);color:var(--warn)"><i class="fas fa-id-card"></i></div>
            <div class="audit-content">
              <div class="audit-title">${esc(k.userName)}</div>
              <div class="audit-desc">Submitted: ${k.submittedAt}</div>
            </div>
            <div class="audit-actions" style="display:flex;gap:8px">
              <button class="btn-sm btn-success" onclick="AdminUI.approveKyc('${k.id}')">Approve</button>
              <button class="btn-sm btn-danger" onclick="AdminUI.rejectKyc('${k.id}')">Reject</button>
            </div>
          </div>`;
        }).join('') || '<div class="empty"><i class="fas fa-check-circle" style="color:var(--success)"></i><p>No pending KYC submissions</p></div>'}
      </div>

      <div class="card">
        <div class="card-header"><h3><i class="fas fa-history"></i> Recently Processed</h3></div>
        <div class="table-wrapper">
          <table>
            <thead><tr><th>User</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              ${processed.map(function(k) {
                return `<tr>
                  <td>${esc(k.userName)}</td>
                  <td><span class="badge ${k.status === 'Approved' ? 'success' : 'error'}">${k.status}</span></td>
                  <td>${k.processedAt || '—'}</td>
                </tr>`;
              }).join('') || '<tr><td colspan="3" style="text-align:center;padding:20px">No processed KYC</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  V.kyc = { render: render };
})();

// Add the KYC handlers to AdminUI
window.AdminUI.approveKyc = function(id) {
  var k = DB.admin.kycQueue.list().find(function(x){ return x.id === id; });
  if (!k) return;
  DB.admin.kycQueue.approve(id); // This updates DB.users kycStatus = 'Verified'
  AuditLogger.logAdminAction('approve_kyc', k.userName + ' (' + k.userId + ')', 'Pending', 'Approved', 'KYC Verified');
  Toast.success('KYC approved');
  AdminApp.go('admin-kyc');
};

window.AdminUI.rejectKyc = function(id) {
  var k = DB.admin.kycQueue.list().find(function(x){ return x.id === id; });
  if (!k) return;
  DB.admin.kycQueue.reject(id); // This updates DB.users kycStatus = 'Rejected'
  AuditLogger.logAdminAction('reject_kyc', k.userName + ' (' + k.userId + ')', 'Pending', 'Rejected', 'KYC Rejected');
  Toast.info('KYC rejected');
  AdminApp.go('admin-kyc');
};