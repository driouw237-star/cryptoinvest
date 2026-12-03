(function () {
  'use strict';

  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    var users = DB.users.list();
    var totalUsers = users.length;
    var verifiedKyc = users.filter(function(u) { return u.kycStatus === 'Verified'; }).length;
    var activeInvestments = DB.investments.listAll().filter(function(i) { return i.status === 'active'; }).length;
    var totalPlatformBalance = users.reduce(function(sum, u) { return sum + Models.getTotalBalance(u); }, 0);
    
    var pendingWithdrawals = DB.admin.withdrawalQueue.list().filter(function(w) { return w.status === 'Pending'; }).length;
    var pendingKyc = DB.admin.kycQueue.list().filter(function(k) { return k.status === 'Pending'; }).length;
    var pendingApprovals = DB.admin.approvals.list().filter(function(a) { return a.status === 'Pending'; }).length;

    return `
      <div class="stats-grid">
        <div class="stat-card">
          <div class="icon-bg" style="background:linear-gradient(135deg,var(--primary),var(--navy))"><i class="fas fa-users"></i></div>
          <div class="stat-label">Total Users</div>
          <div class="stat-value">${totalUsers}</div>
        </div>
        <div class="stat-card">
          <div class="icon-bg" style="background:linear-gradient(135deg,var(--success),#15803d)"><i class="fas fa-user-check"></i></div>
          <div class="stat-label">KYC Verified</div>
          <div class="stat-value">${verifiedKyc}</div>
        </div>
        <div class="stat-card">
          <div class="icon-bg" style="background:linear-gradient(135deg,var(--gold),var(--gold-light))"><i class="fas fa-rocket"></i></div>
          <div class="stat-label">Active Investments</div>
          <div class="stat-value">${activeInvestments}</div>
        </div>
        <div class="stat-card">
          <div class="icon-bg" style="background:linear-gradient(135deg,#8B5CF6,#7C3AED)"><i class="fas fa-wallet"></i></div>
          <div class="stat-label">Platform Balance</div>
          <div class="stat-value">${fmtUSD(totalPlatformBalance)}</div>
        </div>
        <div class="stat-card">
          <div class="icon-bg" style="background:linear-gradient(135deg,#DC2626,#B91C1C)"><i class="fas fa-clock"></i></div>
          <div class="stat-label">Pending Reviews</div>
          <div class="stat-value">${pendingWithdrawals + pendingKyc + pendingApprovals}</div>
          <div class="stat-sub">${pendingWithdrawals} wd · ${pendingKyc} KYC · ${pendingApprovals} appr</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:20px" class="chart-row">
        <div class="card">
          <div class="card-header"><h3><i class="fas fa-chart-line"></i> Platform Volume</h3><span class="badge info">Live</span></div>
          <div class="chart-container"><canvas id="volumeChart"></canvas></div>
        </div>
        <div class="card">
          <div class="card-header"><h3><i class="fas fa-users"></i> User Growth</h3><span class="badge success">+12.4%</span></div>
          <div class="chart-container"><canvas id="usersChart"></canvas></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3><i class="fas fa-history"></i> Recent Admin Actions</h3><span class="link" onclick="AdminApp.go('admin-audit')">View Audit Log</span></div>
        ${DB.audit.list().slice(0, 6).map(function(l) {
          return `<div class="audit-row">
            <div class="audit-icon" style="background:rgba(26,31,113,.1);color:var(--primary)"><i class="fas fa-shield"></i></div>
            <div class="audit-content">
              <div class="audit-title">${esc(l.action)}</div>
              <div class="audit-desc">${esc(l.target)} — ${esc(l.reason || '')}</div>
              <div class="audit-meta"><span><i class="fas fa-user"></i> ${esc(l.adminName)}</span><span><i class="fas fa-clock"></i> ${l.timestamp}</span></div>
            </div>
          </div>`;
        }).join('') || '<div class="empty"><p>No admin actions yet</p></div>'}
      </div>
    `;
  }

  function mount() {
    // Volume Chart
    var volCtx = document.getElementById('volumeChart');
    if (volCtx) {
      AdminApp.destroyChart('volumeChart');
      var volLabels = [], volData = [];
      for (var i = 29; i >= 0; i--) {
        var d = new Date(Date.now() - i * 86400000);
        volLabels.push(d.toLocaleDateString('en', { month:'short', day:'numeric' }));
        volData.push(500000 + Math.random() * 800000);
      }
      var volChart = new Chart(volCtx, {
        type: 'line',
        data: { labels: volLabels, datasets: [{ label: 'Volume', data: volData, borderColor: '#1A1F71', backgroundColor: 'rgba(26,31,113,.08)', fill: true, tension: .4, pointRadius: 0, borderWidth: 2 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { grid: { display: false }, ticks: { callback: function(v){ return '$' + (v/1000).toFixed(0) + 'k'; } } }, x: { grid: { display: false }, ticks: { maxTicksLimit: 8 } } } }
      });
      AdminApp.registerChart('volumeChart', volChart);
    }

    // Users Chart
    var usersCtx = document.getElementById('usersChart');
    if (usersCtx) {
      AdminApp.destroyChart('usersChart');
      var labels = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      var data = [120, 180, 260, 340, 450, 580, 720, 890, 1050, 1240, 1450, 1680];
      var usersChart = new Chart(usersCtx, {
        type: 'bar',
        data: { labels: labels, datasets: [{ label: 'Users', data: data, backgroundColor: 'rgba(232,176,75,.7)', borderColor: '#E8B04B', borderWidth: 1, borderRadius: 6 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { grid: { display: false }, beginAtZero: true }, x: { grid: { display: false } } } }
      });
      AdminApp.registerChart('usersChart', usersChart);
    }
  }

  V.dashboard = { render: render, mount: mount };
})();