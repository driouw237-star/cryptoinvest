(function () {
  'use strict';
  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    var admins = DB.admin.listAll();
    return `
      <div class="card">
        <div class="card-header"><h3><i class="fas fa-user-shield"></i> Admin Team</h3></div>
        <div class="table-wrapper">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th></tr></thead>
            <tbody>
              ${admins.map(function(a) {
                return `<tr>
                  <td>${esc(a.name)}</td>
                  <td>${esc(a.email)}</td>
                  <td><span class="badge ${a.role==='Super Admin'?'gold':'info'}">${a.role}</span></td>
                  <td><span class="badge ${a.active?'success':'error'}">${a.active?'Active':'Inactive'}</span></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }
  V.team = { render: render };
})();