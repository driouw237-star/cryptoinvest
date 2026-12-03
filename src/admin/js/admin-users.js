(function () {
  'use strict';

  var V = window.AdminViews = window.AdminViews || {};

  function getFilteredUsers() {
    var q = (AdminApp.getViewState('adminUserSearch') || '').toLowerCase();
    var kyc = AdminApp.getViewState('adminKycFilter') || 'all';
    var status = AdminApp.getViewState('adminStatusFilter') || 'all';
    var sortKey = AdminApp.getViewState('adminSortKey') || 'joinDate';
    var sortDir = AdminApp.getViewState('adminSortDir') || 'desc';

    return DB.users.list().filter(function(u) {
      var matchQ = !q || (u.name||'').toLowerCase().includes(q) || (u.email||'').toLowerCase().includes(q) || (u.id||'').toLowerCase().includes(q);
      var matchKyc = kyc === 'all' || u.kycStatus === kyc;
      var matchStatus = status === 'all' || u.status === status;
      return matchQ && matchKyc && matchStatus;
    }).sort(function(a, b) {
      var dir = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'balance') return (Models.getTotalBalance(a) - Models.getTotalBalance(b)) * dir;
      if (sortKey === 'name') return (a.name||'').localeCompare(b.name||'') * dir;
      return (a.joinDate||'').localeCompare(b.joinDate||'') * dir;
    });
  }

  function render() {
    var filtered = getFilteredUsers();
    var search = AdminApp.getViewState('adminUserSearch') || '';
    var kyc = AdminApp.getViewState('adminKycFilter') || 'all';
    var status = AdminApp.getViewState('adminStatusFilter') || 'all';
    
    return `
      <div class="card">
        <div class="card-header">
          <h3><i class="fas fa-users"></i> All Users <span class="badge info" style="margin-left:8px">${filtered.length}</span></h3>
        </div>
        <div class="filter-bar">
          <input type="text" id="userSearch" placeholder="Search name, email, ID..." value="${esc(search)}">
          <select id="userKycFilter">
            <option value="all" ${kyc === 'all' ? 'selected' : ''}>All KYC</option>
            <option value="Verified" ${kyc === 'Verified' ? 'selected' : ''}>Verified</option>
            <option value="Pending" ${kyc === 'Pending' ? 'selected' : ''}>Pending</option>
            <option value="Unverified" ${kyc === 'Unverified' ? 'selected' : ''}>Unverified</option>
          </select>
          <select id="userStatusFilter">
            <option value="all" ${status === 'all' ? 'selected' : ''}>All Status</option>
            <option value="Active" ${status === 'Active' ? 'selected' : ''}>Active</option>
            <option value="Suspended" ${status === 'Suspended' ? 'selected' : ''}>Suspended</option>
            <option value="Banned" ${status === 'Banned' ? 'selected' : ''}>Banned</option>
          </select>
        </div>
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Join Date</th>
                <th>KYC</th>
                <th>Balance</th>
                <th>Status</th>
                <th style="text-align:right">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(function(u) {
                var bal = Models.getTotalBalance(u);
                var kycClass = u.kycStatus === 'Verified' ? 'success' : u.kycStatus === 'Pending' ? 'warn' : 'error';
                var statusClass = u.status === 'Active' ? 'success' : u.status === 'Suspended' ? 'warn' : 'error';
                return `<tr>
                  <td>
                    <div class="user-cell">
                      <div class="user-avatar-sm">${(u.name||'?').charAt(0).toUpperCase()}</div>
                      <div class="user-meta">
                        <div class="user-name">${esc(u.name)}</div>
                        <div class="user-email">${esc(u.email)}</div>
                      </div>
                    </div>
                  </td>
                  <td>${u.joinDate}</td>
                  <td><span class="badge ${kycClass}">${u.kycStatus}</span></td>
                  <td>${fmtUSD(bal)}</td>
                  <td><span class="badge ${statusClass}">${u.status}</span></td>
                  <td style="text-align:right">
                    <button class="btn-sm btn-outline" onclick="AdminApp.go('admin-user-detail', {id: '${u.id}'})">Manage</button>
                  </td>
                </tr>`;
              }).join('') || '<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--ts)">No users found</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function mount() {
    var searchInp = document.getElementById('userSearch');
    if (searchInp) {
      var debounced = Utils.debounce(function(e) {
        AdminApp.setViewState('adminUserSearch', e.target.value);
        Router.replace('admin-users');
      }, 300);
      searchInp.addEventListener('input', debounced);
    }

    var kycSel = document.getElementById('userKycFilter');
    if (kycSel) kycSel.addEventListener('change', function(e) {
      AdminApp.setViewState('adminKycFilter', e.target.value);
      Router.replace('admin-users');
    });

    var statSel = document.getElementById('userStatusFilter');
    if (statSel) statSel.addEventListener('change', function(e) {
      AdminApp.setViewState('adminStatusFilter', e.target.value);
      Router.replace('admin-users');
    });
  }

  V.users = { render: render, mount: mount };
})();