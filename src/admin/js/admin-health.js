(function () {
  'use strict';
  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    var storageSize = JSON.stringify(localStorage).length;
    var pendingActions = DB.admin.withdrawalQueue.list().filter(function(w){ return w.status==='Pending'; }).length +
      DB.admin.kycQueue.list().filter(function(k){ return k.status==='Pending'; }).length;

    return `
      <div class="stats-grid">
        <div class="stat-card">
          <div class="icon-bg" style="background:linear-gradient(135deg,var(--success),#15803d)"><i class="fas fa-heartbeat"></i></div>
          <div class="stat-label">Platform Status</div>
          <div class="stat-value" style="font-size:20px;color:var(--success)">LIVE</div>
        </div>
        <div class="stat-card">
          <div class="icon-bg" style="background:linear-gradient(135deg,var(--primary),var(--navy))"><i class="fas fa-user-check"></i></div>
          <div class="stat-label">Active Users</div>
          <div class="stat-value">${DB.users.list().filter(function(u){ return u.status === 'Active'; }).length}</div>
        </div>
        <div class="stat-card">
          <div class="icon-bg" style="background:linear-gradient(135deg,var(--warn),#B45309)"><i class="fas fa-clock"></i></div>
          <div class="stat-label">Pending Actions</div>
          <div class="stat-value">${pendingActions}</div>
        </div>
        <div class="stat-card">
          <div class="icon-bg" style="background:linear-gradient(135deg,#8B5CF6,#7C3AED)"><i class="fas fa-database"></i></div>
          <div class="stat-label">Data Size</div>
          <div class="stat-value">${(storageSize / 1024).toFixed(1)} KB</div>
        </div>
      </div>
    `;
  }
  V.health = { render: render };
})();