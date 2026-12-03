(function () {
  'use strict';

  var V = window.AdminViews = window.AdminViews || {};

  window.AdminUI = {
    /* ---------- WITHDRAWAL QUEUE ---------- */
    approveWithdrawal: function (id) {
      var w = DB.admin.withdrawalQueue.list().find(function(x){ return x.id === id; });
      if (!w) return;

      // Create the transaction in the user's ledger
      DB.wallets.credit(w.userId, 'spot', w.asset, w.amount, 'Withdrawal Approved', 'withdrawal');
      
      // Mark queue as approved
      DB.admin.withdrawalQueue.approve(id);

      // Audit
      AuditLogger.logAdminAction('approve_withdrawal', w.userName + ' (' + w.userId + ')', 'Pending', 'Approved', 'Approved ' + fmtUSD(w.amount) + ' ' + w.asset);

      Toast.success('Withdrawal approved');
      AdminApp.go('admin-withdrawals');
    },

    rejectWithdrawal: function (id) {
      var w = DB.admin.withdrawalQueue.list().find(function(x){ return x.id === id; });
      if (!w) return;

      // Refund the user (since they were debited on request)
      DB.wallets.credit(w.userId, 'spot', w.asset, w.amount, 'Withdrawal Rejected - Refunded', 'refund');

      DB.admin.withdrawalQueue.reject(id);

      AuditLogger.logAdminAction('reject_withdrawal', w.userName + ' (' + w.userId + ')', 'Pending', 'Rejected', 'Rejected ' + fmtUSD(w.amount) + ' ' + w.asset + '. Funds refunded.');

      Toast.info('Withdrawal rejected and funds returned');
      AdminApp.go('admin-withdrawals');
    },

    /* ---------- USER MANAGEMENT ---------- */
    openAdjustBalance: function (userId) {
      var u = DB.users.getById(userId);
      if (!u) return;

      Modal.open(`
        <h2>Adjust Balance</h2>
        <p class="sub">${esc(u.name)} — Current: ${fmtUSD(Models.getTotalBalance(u))}</p>
        <div class="form-group">
          <label>Wallet</label>
          <select id="adjWallet" class="form-control">
            <option value="spot">Spot</option>
            <option value="funding">Funding</option>
            <option value="futures">Futures</option>
          </select>
        </div>
        <div class="form-group">
          <label>Asset</label>
          <select id="adjAsset" class="form-control">
            <option value="USDT">USDT</option>
            <option value="BTC">BTC</option>
            <option value="ETH">ETH</option>
          </select>
        </div>
        <div class="form-group">
          <label>Amount (positive = credit, negative = debit)</label>
          <input type="number" id="adjAmount" class="form-control" placeholder="e.g. 100 or -50" step="any">
        </div>
        <div class="form-group">
          <label>Reason</label>
          <input type="text" id="adjReason" class="form-control" placeholder="Bonus, Correction, etc.">
        </div>
        <button class="btn btn-gold mt-16" onclick="AdminUI.confirmAdjustBalance('${userId}')">Confirm Adjustment</button>
      `);
    },

    confirmAdjustBalance: function (userId) {
      var wallet = document.getElementById('adjWallet').value;
      var asset = document.getElementById('adjAsset').value;
      var amount = parseFloat(document.getElementById('adjAmount').value);
      var reason = document.getElementById('adjReason').value;

      if (!amount || isNaN(amount)) { Toast.error('Enter a valid amount'); return; }

      var u = DB.users.getById(userId);
      var before = u.wallets[wallet][asset] || 0;
      
      var tx;
      if (amount > 0) {
        tx = DB.wallets.credit(userId, wallet, asset, amount, 'Admin Adjustment: ' + reason, 'admin_adjustment');
      } else {
        tx = DB.wallets.debit(userId, wallet, asset, Math.abs(amount), 'Admin Adjustment: ' + reason, 'admin_adjustment');
      }

      if (!tx) { Toast.error('Insufficient funds for debit'); return; }

      AuditLogger.logAdminAction('balance_adjustment', u.name + ' (' + u.id + ')', before + ' ' + asset, (before + amount) + ' ' + asset, reason);
      
      Modal.close();
      Toast.success('Balance adjusted');
      Router.replace('admin-user-detail', { id: userId });
    },

    openChangeStatus: function (userId) {
      var u = DB.users.getById(userId);
      if (!u) return;

      Modal.open(`
        <h2>Change Account Status</h2>
        <p class="sub">Current status: <strong>${u.status}</strong></p>
        <div class="form-group">
          <label>New Status</label>
          <select id="newStatus" class="form-control">
            <option ${u.status==='Active'?'selected':''}>Active</option>
            <option ${u.status==='Suspended'?'selected':''}>Suspended</option>
            <option ${u.status==='Frozen'?'selected':''}>Frozen</option>
            <option ${u.status==='Banned'?'selected':''}>Banned</option>
          </select>
        </div>
        <div class="form-group">
          <label>Reason</label>
          <input type="text" id="statusReason" class="form-control" placeholder="Reason for change...">
        </div>
        <button class="btn btn-primary mt-16" onclick="AdminUI.confirmChangeStatus('${userId}')">Update Status</button>
      `);
    },

    confirmChangeStatus: function (userId) {
      var newStatus = document.getElementById('newStatus').value;
      var reason = document.getElementById('statusReason').value;
      var u = DB.users.getById(userId);
      var oldStatus = u.status;

      DB.users.update(userId, { status: newStatus });
      AuditLogger.logAdminAction('status_change', u.name + ' (' + u.id + ')', oldStatus, newStatus, reason);

      Modal.close();
      Toast.success('Status updated to ' + newStatus);
      Router.replace('admin-user-detail', { id: userId });
    },

    openResetPassword: function (userId) {
      Modal.open(`
        <h2>Reset Password</h2>
        <p class="sub">Set a new password for this user.</p>
        <div class="form-group">
          <label>New Password</label>
          <input type="text" id="newPass" class="form-control" value="${Math.random().toString(36).slice(-10)}">
        </div>
        <button class="btn btn-primary mt-16" onclick="AdminUI.confirmResetPassword('${userId}')">Set Password</button>
      `);
    },

    confirmResetPassword: function (userId) {
      var newPass = document.getElementById('newPass').value;
      DB.users.update(userId, { password: newPass, forcePasswordChange: true });
      AuditLogger.logAdminAction('reset_password', 'User ID: ' + userId, '***', '***', 'Admin reset password');
      Modal.close();
      Toast.success('Password reset');
    },

    openDeleteUser: function (userId) {
      Modal.open(`
        <h2>Delete User</h2>
        <p class="sub">Are you sure you want to permanently delete this user?</p>
        <div class="warn-box"><i class="fas fa-exclamation-triangle"></i><span>This action cannot be undone.</span></div>
        <div class="form-group mt-16">
          <label>Type DELETE to confirm</label>
          <input type="text" id="delConfirm" class="form-control" placeholder="DELETE">
        </div>
        <button class="btn btn-danger mt-16" onclick="AdminUI.confirmDeleteUser('${userId}')">Delete User</button>
      `);
    },

    confirmDeleteUser: function (userId) {
      if (document.getElementById('delConfirm').value !== 'DELETE') {
        Toast.error('Type DELETE to confirm');
        return;
      }
      var u = DB.users.getById(userId);
      DB.users.delete(userId);
      AuditLogger.logAdminAction('delete_user', u.name + ' (' + u.id + ')', 'Active', 'Deleted', 'Permanent deletion');
      Modal.close();
      Toast.success('User deleted');
      AdminApp.go('admin-users');
    }
  };

})();