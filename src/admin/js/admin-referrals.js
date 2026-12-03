(function () {
  'use strict';
  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    var ledger = DB.referrals.ledger();
    return `
      <div class="card">
        <div class="card-header"><h3><i class="fas fa-gift"></i> Commission Ledger</h3></div>
        <div class="table-wrapper">
          <table>
            <thead><tr><th>Referrer</th><th>Referral</th><th>Investment</th><th>Commission</th><th>Date</th></tr></thead>
            <tbody>
              ${ledger.map(function(l) {
                var referrer = DB.users.getById(l.referrerId) || { name: 'Unknown' };
                return `<tr>
                  <td>${esc(referrer.name)}</td>
                  <td>${esc(l.referralName)}</td>
                  <td>${fmtUSD(l.firstInvestment)}</td>
                  <td class="pos">+${fmtUSD(l.commission)}</td>
                  <td>${l.date}</td>
                </tr>`;
              }).join('') || '<tr><td colspan="5" style="text-align:center;padding:20px">No referrals yet</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }
  V.referrals = { render: render };
})();