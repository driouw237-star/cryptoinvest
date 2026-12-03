/* ============================================================
   USER VIEW — NOTIFICATIONS
   ------------------------------------------------------------
   Full notification list with:
   - Unread badge counter (mirrored in topbar by App.refreshShell)
   - Icon per type
   - Unread dot indicator
   - Click to mark read
   - "Mark all as read" link
   - Empty state

   Types map to icons/colors:
     deposit    → green arrow-down
     withdrawal → red arrow-up
     login      → blue shield
     order      → gold check
     payout     → gold coins
     referral   → gold gift
     invest     → primary rocket
     info/other → gray bell
   ============================================================ */

(function () {
  'use strict';

  var V = window.Views = window.Views || {};
  var unsubs = [];

  function user() { return App.getCurrentUser(); }

  function notifColor(type) {
    switch (type) {
      case 'deposit':    return '#16A34A';
      case 'withdrawal': return '#DC2626';
      case 'login':      return '#1A1F71';
      case 'order':      return '#D97706';
      case 'payout':     return '#E8B04B';
      case 'referral':   return '#E8B04B';
      case 'invest':     return '#2A3099';
      default:           return '#64748B';
    }
  }

  function notifIcon(type) {
    switch (type) {
      case 'deposit':    return 'fa-arrow-down';
      case 'withdrawal': return 'fa-arrow-up';
      case 'login':      return 'fa-shield-halved';
      case 'order':      return 'fa-check';
      case 'payout':     return 'fa-coins';
      case 'referral':   return 'fa-gift';
      case 'invest':     return 'fa-rocket';
      default:           return 'fa-bell';
    }
  }

  function renderNotifications(list) {
    if (!Array.isArray(list) || list.length === 0) {
      return '<div class="empty"><i class="fas fa-bell-slash"></i><p>No notifications yet</p></div>';
    }
    return list.map(function (n) {
      var color = notifColor(n.type);
      var icon = notifIcon(n.type);
      var unread = !n.read;
      return ''
        + '<div class="notif-row ' + (unread ? 'unread' : '') + '" data-notif-id="' + esc(String(n.id)) + '">'
        +   '<div class="notif-icon-wrap" '
        +     'style="background:' + color + '1A;color:' + color + '">'
        +     '<i class="fas ' + esc(icon) + '"></i></div>'
        +   '<div class="notif-content">'
        +     '<div class="notif-title">' + esc(n.title || 'Notification')
        +       (unread ? '<span class="notif-unread-dot"></span>' : '') + '</div>'
        +     '<div class="notif-desc">' + esc(n.desc || '') + '</div>'
        +     '<div class="notif-time">' + esc(n.time || '') + '</div>'
        +   '</div>'
        + '</div>';
    }).join('');
  }

  function render() {
    var u = user();
    if (!u) return '';
    var list = Array.isArray(u.notifications) ? u.notifications : [];
    var unread = list.filter(function (n) { return !n.read; }).length;

    return ''
      + '<div class="card">'
      +   '<div class="card-header">'
      +     '<h3>Your Notifications'
      +       (unread > 0
              ? '<span class="badge info" style="margin-left:8px">' + unread + ' new</span>'
              : '')
      +     '</h3>'
      +     (unread > 0
              ? '<span class="link" id="markAllReadBtn" style="cursor:pointer">Mark all as read</span>'
              : '')
      +   '</div>'
      +   renderNotifications(list)
      + '</div>';
  }

  function mount() {
    var u = user();
    if (!u) return;

    Utils.qsa('[data-notif-id]').forEach(function (row) {
      row.addEventListener('click', function () {
        var notifId = row.dataset.notifId;
        markRead(notifId);
      });
    });

    var markAll = document.getElementById('markAllReadBtn');
    if (markAll) {
      markAll.addEventListener('click', markAllRead);
    }

    unsubs.push(Realtime.subscribe(CHANNELS.userNotif(u.id), function () {
      var cur = Router.current();
      if (cur.view === 'notifications') Router.replace('notifications');
    }));
  }

  function unmount() {
    unsubs.forEach(function (u) { try { u(); } catch (e) {} });
    unsubs = [];
  }

  /* ---------------- actions ---------------- */

  function markRead(notifId) {
    var u = user();
    if (!u) return;
    var list = Array.isArray(u.notifications) ? u.notifications.slice() : [];
    var matched = null;
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(notifId)) {
        list[i].read = true;
        matched = list[i];
        break;
      }
    }
    if (!matched) return;
    DB.users.update(u.id, { notifications: list });
    Router.replace('notifications');
  }

  function markAllRead() {
    var u = user();
    if (!u) return;
    var list = Array.isArray(u.notifications) ? u.notifications.slice() : [];
    list.forEach(function (n) { n.read = true; });
    DB.users.update(u.id, { notifications: list });
    Toast.success('All marked as read');
    Router.replace('notifications');
  }

  V.notifications = { render: render, mount: mount, unmount: unmount };

})();