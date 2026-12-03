(function () {
  'use strict';

  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    var txs = DB.transactions.listAll();
    
    return `
      <div class="card">
        <div class="card-header">
          <h3><i class="fas fa-exchange-alt"></i> Global Transaction Log <span class="badge info" style="margin-left:8px">${txs.length}</span></h3>
        </div>
        <div class="filter-bar">
          <input type="text" id="txSearch" placeholder="Search user, asset..." oninput="AdminUI.filterTransactions()">
          <select id="txType" onchange="AdminUI.filterTransactions()">
            <option value="all">All Types</option>
            <option value="deposit">Deposits</option>
            <option value="withdrawal">Withdrawals</option>
            <option value="order">Orders</option>
            <option value="payout">Payouts</option>
            <option value="referral">Referrals</option>
          </select>
        </div>
        <div class="table-wrapper">
          <table>
            <thead><tr><th>User</th><th>Type</th><th>Asset</th><th>Amount</th><th>Value</th><th>Date</th></tr></thead>
            <tbody id="txBody">
              ${txs.slice(0, 100).map(function(t) {
                return `<tr>
                  <td><div class="user-cell"><div class="user-avatar-sm">${(t.userName||'?').charAt(0)}</div><div class="user-meta"><div class="user-name">${esc(t.userName)}</div><div class="user-email">${esc(t.userEmail)}</div></div></div></td>
                  <td><span class="badge ${t.type === 'deposit' ? 'success' : t.type === 'withdrawal' ? 'error' : 'info'}">${t.type}</span></td>
                  <td>${t.asset}</td>
                  <td class="${t.amount > 0 ? 'pos' : 'neg'}">${t.amount > 0 ? '+' : ''}${t.amount}</td>
                  <td>${fmtUSD(t.value)}</td>
                  <td>${t.date}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  V.transactions = { render: render };
})();

window.AdminUI.filterTransactions = function() {
  var q = (document.getElementById('txSearch')?.value || '').toLowerCase();
  var type = document.getElementById('txType')?.value || 'all';
  var tbody = document.getElementById('txBody');
  if (!tbody) return;

  var filtered = DB.transactions.listAll().filter(function(t) {
    var matchQ = !q || (t.userName||'').toLowerCase().includes(q) || (t.asset||'').toLowerCase().includes(q) || (t.id||'').toLowerCase().includes(q);
    var matchType = type === 'all' || t.type === type;
    return matchQ && matchType;
  });

  tbody.innerHTML = filtered.slice(0, 100).map(function(t) {
    return `<tr>
      <td><div class="user-cell"><div class="user-avatar-sm">${(t.userName||'?').charAt(0)}</div><div class="user-meta"><div class="user-name">${esc(t.userName)}</div><div class="user-email">${esc(t.userEmail)}</div></div></div></td>
      <td><span class="badge ${t.type === 'deposit' ? 'success' : t.type === 'withdrawal' ? 'error' : 'info'}">${t.type}</span></td>
      <td>${t.asset}</td>
      <td class="${t.amount > 0 ? 'pos' : 'neg'}">${t.amount > 0 ? '+' : ''}${t.amount}</td>
      <td>${fmtUSD(t.value)}</td>
      <td>${t.date}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="6" style="text-align:center;padding:20px">No transactions found</td></tr>';
};