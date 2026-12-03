(function () {
  'use strict';

  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    var logs = DB.audit.list();

    return `
      <div class="card">
        <div class="card-header">
          <h3><i class="fas fa-history"></i> Audit Log <span class="badge info" style="margin-left:8px">${logs.length}</span></h3>
          <button class="btn btn-secondary btn-sm" onclick="Toast.info('Export CSV clicked')"><i class="fas fa-download"></i> Export</button>
        </div>
        <div class="filter-bar">
          <input type="text" id="auditSearch" placeholder="Search action, admin, target..." oninput="AdminUI.filterAudit(this.value)">
        </div>
        <div id="auditList">
          ${logs.slice(0, 100).map(function(l) {
            return `<div class="audit-row">
              <div class="audit-icon" style="background:rgba(26,31,113,.1);color:var(--primary)"><i class="fas fa-shield"></i></div>
              <div class="audit-content">
                <div class="audit-title">${esc(l.action)}</div>
                <div class="audit-desc">${esc(l.target)} — ${esc(l.before)} → ${esc(l.after)} ${l.reason ? '· ' + esc(l.reason) : ''}</div>
                <div class="audit-meta"><span><i class="fas fa-user"></i> ${esc(l.adminName)}</span><span><i class="fas fa-clock"></i> ${l.timestamp}</span></div>
              </div>
            </div>`;
          }).join('') || '<div class="empty"><p>No audit entries found</p></div>'}
        </div>
      </div>
    `;
  }

  V.audit = { render: render };
})();

// Add the filter handler to AdminUI
window.AdminUI.filterAudit = function(q) {
  var container = document.getElementById('auditList');
  if (!container) return;
  
  var filtered = DB.audit.list().filter(function(l) {
    var hay = ((l.action||'') + ' ' + (l.adminName||'') + ' ' + (l.target||'')).toLowerCase();
    return hay.includes(q.toLowerCase());
  });

  container.innerHTML = filtered.slice(0, 100).map(function(l) {
    return `<div class="audit-row">
      <div class="audit-icon" style="background:rgba(26,31,113,.1);color:var(--primary)"><i class="fas fa-shield"></i></div>
      <div class="audit-content">
        <div class="audit-title">${esc(l.action)}</div>
        <div class="audit-desc">${esc(l.target)} — ${esc(l.before)} → ${esc(l.after)} ${l.reason ? '· ' + esc(l.reason) : ''}</div>
        <div class="audit-meta"><span><i class="fas fa-user"></i> ${esc(l.adminName)}</span><span><i class="fas fa-clock"></i> ${l.timestamp}</span></div>
      </div>
    </div>`;
  }).join('') || '<div class="empty"><p>No matching audit entries</p></div>';
};