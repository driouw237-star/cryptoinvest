/* ============================================================
   USER VIEW — EARN
   ------------------------------------------------------------
   Four product tabs:
     - simple     : flexible + fixed-term savings (5 products)
     - staking    : validator staking for 4 assets
     - launchpool : yield farms (2 live)
     - advanced   : dual investment + yield (view-only)

   Positions list at bottom shows active earn positions from
   user.earnPositions[] (in-memory + persisted per-user via
   DB.users.update).

   Subscribe flow:
   - Modal asks for amount
   - Debits from spot wallet → credits to earn wallet
   - Adds position to user.earnPositions[]
   - On redeem: reverses (earn → spot), removes position
   ============================================================ */

(function () {
  'use strict';

  var V = window.Views = window.Views || {};

  /* ---------------- helpers ---------------- */

  function user() { return App.getCurrentUser(); }

  function getPrices() {
    var sim = App.getViewState('prices');
    return (Array.isArray(sim) && sim.length) ? sim : window.COINS;
  }

  function coinColor(ticker) {
    for (var i = 0; i < getPrices().length; i++) {
      if (getPrices()[i].ticker === ticker) return getPrices()[i].color;
    }
    return '#888';
  }

  function capFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  /* user.earnPositions — normalized per-user array. Stored on user
     object so it survives logout. If missing, treat as empty. */
  function getPositions(u) {
    return Array.isArray(u.earnPositions) ? u.earnPositions : [];
  }
  function savePositions(u, list) {
    DB.users.update(u.id, { earnPositions: list });
  }

  /* ---------------- tabs ---------------- */

  function tabsRow() {
    var current = App.getViewState('earnTab') || 'simple';
    var tabs = ['simple', 'staking', 'launchpool', 'advanced'];
    return ''
      + '<div class="tabs" style="display:flex;gap:4px;border-bottom:1px solid var(--platinum);'
      +     'margin-bottom:16px;overflow-x:auto">'
      +   tabs.map(function (t) {
          return '<div data-earn-tab="' + t + '" style="padding:10px 18px;font-size:13px;'
            + 'font-weight:700;cursor:pointer;white-space:nowrap;border-bottom:2px solid transparent;'
            + (current === t ? 'color:var(--primary);border-bottom-color:var(--gold)' : 'color:var(--ts)')
            + '">' + capFirst(t) + '</div>';
        }).join('')
      + '</div>';
  }

  /* ---------------- simple earn ---------------- */

  function renderSimpleEarn() {
    var products = [
      { id:'usdt-flex',   asset:'USDT', apy:8.5,  dur:'Flexible', min:10 },
      { id:'btc-flex',    asset:'BTC',  apy:4.2,  dur:'Flexible', min:0.001 },
      { id:'eth-flex',    asset:'ETH',  apy:5.8,  dur:'Flexible', min:0.01 },
      { id:'usdt-30',     asset:'USDT', apy:12.5, dur:'30 Days',  min:100 },
      { id:'eth-90',      asset:'ETH',  apy:9.2,  dur:'90 Days',  min:0.1 }
    ];
    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Simple Earn Products</h3></div>'
      +   products.map(function (p) {
          return ''
            + '<div class="wallet-row">'
            +   '<div class="wr-asset">'
            +     '<div class="mkt-icon" style="background:' + esc(coinColor(p.asset)) + '">'
            +       esc(p.asset.charAt(0)) + '</div>'
            +     '<div class="wr-info">'
            +       '<div class="wr-name">' + esc(p.asset) + ' - ' + esc(p.dur) + '</div>'
            +       '<div class="wr-bal">Min: ' + p.min + ' ' + esc(p.asset) + '</div>'
            +     '</div>'
            +   '</div>'
            +   '<div class="wr-value pos">' + p.apy + '% APY</div>'
            +   '<button class="wr-btn" data-earn-sub="' + esc(p.id) + '" '
            +     'data-earn-asset="' + esc(p.asset) + '" '
            +     'data-earn-apy="' + p.apy + '" '
            +     'data-earn-dur="' + esc(p.dur) + '" '
            +     'data-earn-min="' + p.min + '">Subscribe</button>'
            + '</div>';
        }).join('')
      + '</div>';
  }

  /* ---------------- staking ---------------- */

  function renderStaking() {
    var products = [
      { asset: 'ETH',  apy: 4.5 },
      { asset: 'SOL',  apy: 6.8 },
      { asset: 'ADA',  apy: 3.2 },
      { asset: 'DOT',  apy: 12.4 }
    ];
    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Staking</h3></div>'
      +   products.map(function (p) {
          return ''
            + '<div class="wallet-row">'
            +   '<div class="wr-asset">'
            +     '<div class="mkt-icon" style="background:' + esc(coinColor(p.asset)) + '">'
            +       esc(p.asset.charAt(0)) + '</div>'
            +     '<div class="wr-info">'
            +       '<div class="wr-name">' + esc(p.asset) + '</div>'
            +       '<div class="wr-bal">Flexible staking</div>'
            +     '</div>'
            +   '</div>'
            +   '<div class="wr-value pos">' + p.apy + '% APY</div>'
            +   '<button class="wr-btn" data-earn-sub="stake-' + esc(p.asset) + '" '
            +     'data-earn-asset="' + esc(p.asset) + '" '
            +     'data-earn-apy="' + p.apy + '" '
            +     'data-earn-dur="Flexible" '
            +     'data-earn-min="0">Stake</button>'
            + '</div>';
        }).join('')
      + '</div>';
  }

  /* ---------------- launchpool ---------------- */

  function renderLaunchpool() {
    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Launchpool</h3></div>'
      +   '<div class="wallet-row">'
      +     '<div class="wr-info">'
      +       '<div class="wr-name">Farm NEW/USDT</div>'
      +       '<div class="wr-bal">Ends in 5 days • Total rewards: 1M NEW</div>'
      +     '</div>'
      +     '<button class="wr-btn" id="joinPool1Btn">Join</button>'
      +   '</div>'
      +   '<div class="wallet-row">'
      +     '<div class="wr-info">'
      +       '<div class="wr-name">Farm XYZ/USDT</div>'
      +       '<div class="wr-bal">Ends in 12 days • Total rewards: 500K XYZ</div>'
      +     '</div>'
      +     '<button class="wr-btn" id="joinPool2Btn">Join</button>'
      +   '</div>'
      + '</div>';
  }

  /* ---------------- advanced ---------------- */

  function renderAdvanced() {
    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Advanced Products</h3></div>'
      +   '<div class="wallet-row">'
      +     '<div class="wr-info">'
      +       '<div class="wr-name">Dual Investment BTC</div>'
      +       '<div class="wr-bal">Up to 45% APY if price stays below strike</div>'
      +     '</div>'
      +     '<button class="wr-btn" data-coming-soon>View</button>'
      +   '</div>'
      +   '<div class="wallet-row">'
      +     '<div class="wr-info">'
      +       '<div class="wr-name">BTC Yield</div>'
      +       '<div class="wr-bal">Earn 6% APY on BTC</div>'
      +     '</div>'
      +     '<button class="wr-btn" data-coming-soon>View</button>'
      +   '</div>'
      + '</div>';
  }

  /* ---------------- positions ---------------- */

  function positionsCard(u) {
    var list = getPositions(u);
    var body = list.length === 0
      ? '<div class="empty"><p>No active positions</p></div>'
      : list.map(function (p) {
          return ''
            + '<div class="wallet-row">'
            +   '<div class="wr-info">'
            +     '<div class="wr-name">' + esc(p.asset) + ' - ' + esc(p.dur) + '</div>'
            +     '<div class="wr-bal">' + p.amount + ' ' + esc(p.asset)
            +       ' @ ' + p.apy + '% APY</div>'
            +   '</div>'
            +   '<button class="wr-btn" data-earn-redeem="' + esc(p.id) + '">Redeem</button>'
            + '</div>';
        }).join('');

    return ''
      + '<div class="card mt-16">'
      +   '<div class="card-header"><h3>My Positions</h3></div>'
      +   body
      + '</div>';
  }

  /* ---------------- view module ---------------- */

  function render() {
    var u = user();
    if (!u) return '';
    var tab = App.getViewState('earnTab') || 'simple';

    var body =
        tab === 'simple'     ? renderSimpleEarn()
      : tab === 'staking'    ? renderStaking()
      : tab === 'launchpool' ? renderLaunchpool()
      :                        renderAdvanced();

    return tabsRow() + body + positionsCard(u);
  }

  function mount() {
    var u = user();
    if (!u) return;

    /* ------- tab switching ------- */
    Utils.qsa('[data-earn-tab]').forEach(function (el) {
      el.addEventListener('click', function () {
        App.setViewState('earnTab', el.dataset.earnTab);
        Router.replace('earn');
      });
    });

    /* ------- subscribe buttons ------- */
    Utils.qsa('[data-earn-sub]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openSubscribeModal({
          asset: btn.dataset.earnAsset,
          apy: parseFloat(btn.dataset.earnApy) || 0,
          dur: btn.dataset.earnDur,
          min: parseFloat(btn.dataset.earnMin) || 0
        });
      });
    });

    /* ------- redeem buttons ------- */
    Utils.qsa('[data-earn-redeem]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        redeemPosition(btn.dataset.earnRedeem);
      });
    });

    /* ------- launchpool joins ------- */
    var joinPool1 = document.getElementById('joinPool1Btn');
    if (joinPool1) joinPool1.addEventListener('click', function () {
      Toast.success('Joined Launchpool');
    });
    var joinPool2 = document.getElementById('joinPool2Btn');
    if (joinPool2) joinPool2.addEventListener('click', function () {
      Toast.success('Joined Launchpool');
    });

    /* ------- coming soon ------- */
    Utils.qsa('[data-coming-soon]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Toast.info('Feature coming soon');
      });
    });
  }

  function unmount() { /* no subscriptions */ }

  /* ---------------- subscribe flow ---------------- */

  function openSubscribeModal(cfg) {
    var u = user();
    if (!u) return;
    var balance = (u.wallets.spot && u.wallets.spot[cfg.asset]) || 0;

    Modal.open(
      '<h2>Subscribe to Earn</h2>'
      + '<p class="sub">' + esc(cfg.asset) + ' • ' + cfg.apy + '% APY • ' + esc(cfg.dur) + '</p>'
      + '<div class="profile-section">'
      +   '<div class="profile-row"><span class="pr-label">Asset</span>'
      +     '<span class="pr-value">' + esc(cfg.asset) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">APY</span>'
      +     '<span class="pr-value pos">' + cfg.apy + '%</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Duration</span>'
      +     '<span class="pr-value">' + esc(cfg.dur) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Min Amount</span>'
      +     '<span class="pr-value">' + cfg.min + ' ' + esc(cfg.asset) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Available</span>'
      +     '<span class="pr-value">' + balance + ' ' + esc(cfg.asset) + '</span></div>'
      + '</div>'
      + '<div class="form-group mt-16">'
      +   '<label>Amount (' + esc(cfg.asset) + ')</label>'
      +   '<input type="number" class="form-control" id="subAmt" placeholder="0.00" step="any">'
      + '</div>'
      + '<button class="btn btn-primary" type="button" id="confirmSubBtn">Confirm Subscription</button>'
    );

    var confirmBtn = document.getElementById('confirmSubBtn');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', function () {
        confirmSubscribe(cfg);
      });
    }
  }

  function confirmSubscribe(cfg) {
    var u = user();
    if (!u) return;

    var amt = parseFloat((document.getElementById('subAmt') || {}).value);
    if (!amt || amt <= 0) { Toast.error('Enter a valid amount'); return; }
    if (amt < cfg.min) { Toast.error('Minimum is ' + cfg.min + ' ' + cfg.asset); return; }

    var have = (u.wallets.spot && u.wallets.spot[cfg.asset]) || 0;
    if (amt > have) {
      Toast.error('Insufficient ' + cfg.asset + ' balance');
      return;
    }

    /* 1. Debit spot → credit earn */
    var debitTx = DB.wallets.debit(u.id, 'spot', cfg.asset, amt,
      'Subscribed to ' + cfg.dur + ' ' + cfg.asset + ' earn', 'transfer');
    if (!debitTx) { Toast.error('Subscription failed'); return; }

    DB.wallets.credit(u.id, 'earn', cfg.asset, amt,
      'Subscribed to ' + cfg.dur + ' ' + cfg.asset + ' earn', 'transfer');

    /* 2. Add position */
    var positions = getPositions(u).slice();
    positions.push({
      id: 'ep_' + Date.now(),
      asset: cfg.asset,
      amount: amt,
      apy: cfg.apy,
      dur: cfg.dur,
      start: new Date().toISOString(),
      interest: 0
    });
    savePositions(u, positions);

    Modal.close();
    Toast.success('Subscription successful');
    Router.replace('earn');
  }

  function redeemPosition(positionId) {
    var u = user();
    if (!u) return;
    var positions = getPositions(u).slice();
    var found = null;
    for (var i = 0; i < positions.length; i++) {
      if (positions[i].id === positionId) { found = positions[i]; break; }
    }
    if (!found) { Toast.error('Position not found'); return; }

    /* Reverse: debit earn → credit spot */
    var debitTx = DB.wallets.debit(u.id, 'earn', found.asset, found.amount,
      'Redeemed ' + found.dur + ' ' + found.asset + ' earn', 'transfer');
    if (!debitTx) { Toast.error('Redeem failed'); return; }

    DB.wallets.credit(u.id, 'spot', found.asset, found.amount,
      'Redeemed ' + found.dur + ' ' + found.asset + ' earn', 'transfer');

    var remaining = positions.filter(function (p) { return p.id !== positionId; });
    savePositions(u, remaining);

    Toast.success('Redeemed successfully');
    Router.replace('earn');
  }

  V.earn = { render: render, mount: mount, unmount: unmount };

})();