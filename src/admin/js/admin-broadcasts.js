(function () {
  'use strict';
  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    return `
      <div class="card">
        <div class="card-header"><h3><i class="fas fa-bullhorn"></i> Send Broadcast</h3></div>
        <div class="form-group"><label>Title</label><input type="text" id="bcastTitle" class="form-control" placeholder="Announcement title"></div>
        <div class="form-group"><label>Message</label><textarea id="bcastBody" class="form-control" rows="3" placeholder="Your message to all users..."></textarea></div>
        <button class="btn btn-gold mt-16" onclick="AdminUI.sendBroadcast()">Send to All Users</button>
      </div>
    `;
  }
  V.broadcasts = { render: render };
})();

window.AdminUI.sendBroadcast = function() {
  var title = document.getElementById('bcastTitle').value;
  var body = document.getElementById('bcastBody').value;
  if (!title || !body) { Toast.error('Fill in all fields'); return; }
  var res = DB.notifications.broadcast({ target: 'all', title: title, body: body, type: 'info', sentByAdminId: AuthService.currentAdmin().id });
  Toast.success('Broadcast sent to ' + res.recipientCount + ' users');
  AdminApp.go('admin-dashboard');
};