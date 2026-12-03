(function () {
  'use strict';
  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    var chats = DB.chats.listAll();
    return `
      <div class="card">
        <div class="card-header"><h3><i class="fas fa-headset"></i> Support Chats</h3></div>
        ${chats.map(function(c) {
          return `<div class="audit-row">
            <div class="audit-icon" style="background:rgba(26,31,113,.1);color:var(--primary)"><i class="fas fa-comment"></i></div>
            <div class="audit-content">
              <div class="audit-title">${esc(c.userName)}</div>
              <div class="audit-desc">Topic: ${esc(c.topic)}</div>
            </div>
            <div class="audit-actions">
              <span class="badge ${c.status === 'open' ? 'warn' : 'success'}">${c.status}</span>
            </div>
          </div>`;
        }).join('') || '<div class="empty"><p>No active chats</p></div>'}
      </div>
    `;
  }
  V.tickets = { render: render };
})();