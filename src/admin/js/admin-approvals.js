(function () {
  'use strict';
  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    var approvals = DB.admin.approvals.list();
    var pending = approvals.filter(function(a){ return a.status === 'Pending'; });
    var processed = approvals.filter(function(a){ return a.status !== 'Pending'; });

    return `
      <div class="card">
        <div class="card-header"><h3><i class="fas fa-clipboard-check"></i> Pending Approvals <span class="badge warn">${pending.length}</span></h3></div>
        ${pending.map(function(a) {
          return `<div class="audit-row">
            <div class="audit-icon" style="background:rgba(217,119,6,.1);color:var(--warn)"><i class="fas fa-hourglass-half"></i></div>
            <div class="audit-content">
              <div class="audit-title">${esc(a.description)}</div>
              <div class="audit-desc">Requested by ${esc(a.requestedBy)}</div>
            </div>
            <div class="audit-actions" style="display:flex;gap:8px">
              <button class="btn-sm btn-success" onclick="AdminUI.approveAction('${a.id}')">Approve</button>
              <button class="btn-sm btn-danger" onclick="AdminUI.rejectAction('${a.id}')">Reject</button>
            </div>
          </div>`;
        }).join('') || '<div class="empty"><p>No pending approvals</p></div>'}
      </div>

      <div class="card">
        <div class="card-header"><h3><i class="fas fa-history"></i> Processed Approvals</h3></div>
        ${processed.map(function(a) {
          return `<div class="audit-row">
            <div class="audit-icon" style="background:${a.status === 'Approved' ? 'rgba(22,163,74,.1)' : 'rgba(220,38,38,.1)'};color:${a.status === 'Approved' ? 'var(--success)' : 'var(--error)'}"><i class="fas fa-${a.status === 'Approved' ? 'check' : 'times'}"></i></div>
            <div class="audit-content">
              <div class="audit-title">${esc(a.description)}</div>
              <div class="audit-desc">${a.status} by ${esc(a.processedBy || '—')}</div>
            </div>
          </div>`;
        }).join('') || '<div class="empty"><p>No processed approvals</p></div>'}
      </div>
    `;
  }
  V.approvals = { render: render };
})();

window.AdminUI.approveAction = function(id) {
  var res = DB.admin.approvals.approve(id, AuthService.currentAdmin().id);
  if (!res.ok) { Toast.error(res.error === 'self_approval_blocked' ? 'You cannot approve your own request' : 'Approval failed'); return; }
  Toast.success('Action approved and executed');
  AdminApp.go('admin-approvals');
};
window.AdminUI.rejectAction = function(id) {
  DB.admin.approvals.reject(id, AuthService.currentAdmin().id);
  Toast.info('Action rejected');
  AdminApp.go('admin-approvals');
};