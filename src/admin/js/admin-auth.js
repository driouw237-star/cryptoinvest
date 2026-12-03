(function () {
  'use strict';

  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    return `
      <div class="auth-screen">
        <div class="auth-card">
          <div class="auth-logo">
            <h1>Investr-tfxCrypto</h1>
            <p>Administration Control Room</p>
            <div class="admin-chip"><i class="fas fa-shield-halved"></i> Restricted Access</div>
          </div>
          <form id="adminLoginForm">
            <div class="form-group">
              <label>Admin Email</label>
              <input type="email" id="adminEmail" class="form-control" placeholder="admin@investr-tfxcrypto.com" autocomplete="username">
            </div>
            <div class="form-group">
              <label>Password</label>
              <input type="password" id="adminPass" class="form-control" placeholder="Password" autocomplete="current-password">
            </div>
            <div class="form-group">
              <label>2FA Code</label>
              <input type="text" id="admin2FA" class="form-control" placeholder="000000" maxlength="6">
            </div>
            <button type="submit" class="btn btn-primary" id="adminLoginBtn">Sign In to Admin Panel</button>
          </form>
          <div class="auth-note">
            Super Admin: <strong>admin@investr-tfxcrypto.com</strong> / <strong>Admin123!</strong><br>
            Finance: <strong>finance@investr-tfxcrypto.com</strong> / <strong>Finance123!</strong><br>
            2FA code: any 6 digits (demo)
          </div>
        </div>
      </div>
    `;
  }

  function mount() {
    var form = document.getElementById('adminLoginForm');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var email = document.getElementById('adminEmail').value.trim();
        var pass = document.getElementById('adminPass').value;
        var code = document.getElementById('admin2FA').value.trim();
        var btn = document.getElementById('adminLoginBtn');

        btn.disabled = true;
        btn.innerHTML = '<span class="spinner"></span>Signing in...';

        setTimeout(function () {
          var res = AuthService.adminSignIn(email, pass, code);
          if (res.error) {
            btn.disabled = false;
            btn.textContent = 'Sign In to Admin Panel';
            Toast.error(res.error);
          } else {
            Toast.success('Welcome, ' + res.admin.name.split(' ')[0]);
            Router.clearHistory();
            Router.replace('admin-dashboard');
          }
        }, 600);
      });
    }
  }

  V.auth = { render: render, mount: mount };
})();