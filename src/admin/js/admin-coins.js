(function () {
  'use strict';
  var V = window.AdminViews = window.AdminViews || {};

  function render() {
    var coins = window.COINS;
    return `
      <div class="card">
        <div class="card-header"><h3><i class="fas fa-coins"></i> Coin Settings</h3></div>
        <div class="table-wrapper">
          <table>
            <thead><tr><th>Coin</th><th>Price (USD)</th><th>24h Change</th></tr></thead>
            <tbody>
              ${coins.map(function(c) {
                return `<tr>
                  <td><div class="user-cell"><div class="user-avatar-sm" style="background:${c.color}">${c.ticker.charAt(0)}</div><div class="user-meta"><div class="user-name">${c.name}</div><div class="user-email">${c.ticker}</div></div></div></td>
                  <td>$${fmtPrice(c.price)}</td>
                  <td class="${c.change >= 0 ? 'pos' : 'neg'}">${c.change >= 0 ? '+' : ''}${c.change.toFixed(2)}%</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }
  V.coins = { render: render };
})();