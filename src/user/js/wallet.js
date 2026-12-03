/* ============================================================
   USER VIEW — WALLET
   ------------------------------------------------------------
   5 sub-wallets (spot / funding / futures / earn / margin) with:
   - Overview card: total value + doughnut pie
   - Tab strip to switch wallet
   - Per-asset list: qty, USD value, Deposit / Withdraw / Trade
   - Hide-zero-balances checkbox
   - Quick actions: Deposit / Withdraw / Buy / Transfer
   - Transfer modal (moves between two wallets)

   Live updates:
   - user:<id>:wallets
   ============================================================ */

(function () {
  'use strict';

  var V = window.Views = window.Views || {};
  var unsubs = [];

  var WALLETS = ['spot', 'funding', 'futures', 'earn', 'margin'];

  /* ---------------- helpers ---------------- */

  function getPrices() {
    var sim = App.getViewState('prices');
    return (Array.isArray(sim) && sim.length) ? sim : window.COINS;
  }
  function priceMap() {
    var m = {};
    getPrices().forEach(function (c) { m[c.ticker] = Number(c.price) || 0; });
    return m;
  }
  function coinMeta(ticker) {
    var list = getPrices();
    for (var i = 0; i < list.length; i++) if (list[i].ticker === ticker) return list[i];
    return { ticker: ticker, name: ticker, color: '#888', price: ticker === 'USDT' ? 1 : 0 };
  }
  function usdOf(qty, ticker, prices) {
    var price = ticker === 'USDT' ? 1 : (prices[ticker] || 0);
    return (Number(qty) || 0) * price;
  }
  function totalAcrossWallets(user, prices) {
    var total = 0;
    WALLETS.forEach(function (w) {
      var holdings = (user.wallets && user.wallets[w]) || {};
      Object.keys(holdings).forEach(function (t) {
        total += usdOf(holdings[t], t, prices);
      });
    });
    return total;
  }
  function walletUSD(user, walletName, prices) {
    var total = 0;
    var holdings = (user.wallets && user.wallets[walletName]) || {};
    Object.keys(holdings).forEach(function (t) {
      total += usdOf(holdings[t], t, prices);
    });
    return total;
  }
  function capFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  /* ---------------- partials ---------------- */

  function overviewCard(user) {
    var prices = priceMap();
    var total = totalAcrossWallets(user, prices);
    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Overview</h3></div>'
      +   '<div style="background:linear-gradient(135deg,var(--navy),var(--primary));'
      +       'padding:24px;border-radius:16px;color:#fff">'
      +     '<span style="font-size:11px;font-weight:700;text-transform:uppercase;'
      +         'letter-spacing:1px;color:rgba(255,255,255,.7)">Total Value</span>'
      +     '<div style="font-size:30px;font-weight:900;margin-top:4px">' + fmtUSD(total) + '</div>'
      +   '</div>'
      +   '<div class="chart-wrap mt-16" style="height:160px"><canvas id="walletPie"></canvas></div>'
      + '</div>';
  }

  function tabStrip() {
    var current = App.getViewState('walletTab') || 'spot';
    return ''
      + '<div style="display:flex;gap:4px;margin-bottom:16px;overflow-x:auto;'
      +     'border-bottom:1px solid var(--platinum)">'
      +   WALLETS.map(function (w) {
          var active = w === current;
          return '<div data-wallet-tab="' + w + '" style="padding:10px 18px;font-size:12px;'
            + 'font-weight:700;cursor:pointer;white-space:nowrap;border-bottom:2px solid transparent;'
            + (active ? 'color:var(--primary);border-bottom-color:var(--gold)' : 'color:var(--ts)')
            + '">' + capFirst(w) + '</div>';
        }).join('')
      + '</div>';
  }

  function walletCard(user) {
    var current = App.getViewState('walletTab') || 'spot';
    var prices = priceMap();
    var hideZero = App.getViewState('hideZero') || false;
    var holdings = (user.wallets && user.wallets[current]) || {};
    var tickers = Object.keys(holdings);
    if (hideZero) {
      tickers = tickers.filter(function (t) { return Number(holdings[t]) > 0; });
    }
    /* Sort by USD value descending */
    tickers.sort(function (a, b) {
      return usdOf(holdings[b], b, prices) - usdOf(holdings[a], a, prices);
    });

    var listHTML = tickers.length === 0
      ? '<div class="empty"><i class="fas fa-wallet"></i><p>No assets in this wallet</p></div>'
      : tickers.map(function (t) {
          var meta = coinMeta(t);
          var qty = Number(holdings[t]) || 0;
          var usd = usdOf(qty, t, prices);
          return ''
            + '<div class="wallet-row">'
            +   '<div class="wr-asset">'
            +     '<div class="mkt-icon" style="background:' + esc(meta.color) + '">'
            +       esc(t.charAt(0)) + '</div>'
            +     '<div class="wr-info">'
            +       '<div class="wr-name">' + esc(meta.name) + '</div>'
            +       '<div class="wr-bal">' + qty + ' ' + esc(t) + '</div>'
            +     '</div>'
            +   '</div>'
            +   '<div class="wr-value">' + fmtUSD(usd) + '</div>'
            +   '<div class="wr-actions">'
            +     '<button class="wr-btn" data-wr-deposit>Deposit</button>'
            +     '<button class="wr-btn" data-wr-withdraw>Withdraw</button>'
            +     '<button class="wr-btn" data-wr-trade="' + esc(t) + '">Trade</button>'
            +   '</div>'
            + '</div>';
        }).join('');

    return ''
      + '<div class="card">'
      +   '<div class="card-header">'
      +     '<h3>' + capFirst(current) + ' Wallet</h3>'
      +     '<label class="checkbox-row" style="margin:0">'
      +       '<input type="checkbox" id="hideZeroCb" ' + (hideZero ? 'checked' : '') + '>'
      +       '<span>Hide zero balances</span>'
      +     '</label>'
      +   '</div>'
      +   '<div id="walletList">' + listHTML + '</div>'
      + '</div>';
  }

  function quickActionsCard() {
    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Quick Actions</h3></div>'
      +   '<div class="grid-2">'
      +     '<button class="btn btn-primary" data-nav="deposit"><i class="fas fa-arrow-down"></i> Deposit</button>'
      +     '<button class="btn btn-secondary" data-nav="withdraw"><i class="fas fa-arrow-up"></i> Withdraw</button>'
      +     '<button class="btn btn-gold" data-nav="buy"><i class="fas fa-cart-shopping"></i> Buy Crypto</button>'
      +     '<button class="btn btn-secondary" id="transferBtn"><i class="fas fa-arrow-right-arrow-left"></i> Transfer</button>'
      +   '</div>'
      + '</div>';
  }

  /* ---------------- view module ---------------- */

  function render() {
    var user = App.getCurrentUser();
    if (!user) return '';
    return overviewCard(user) + tabStrip() + walletCard(user) + quickActionsCard();
  }

  function mount() {
    var user = App.getCurrentUser();
    if (!user) return;

    initPie(user);

    Utils.qsa('[data-wallet-tab]').forEach(function (el) {
      el.addEventListener('click', function () {
        App.setViewState('walletTab', el.dataset.walletTab);
        Router.replace('wallet');
      });
    });

    var hideZeroCb = document.getElementById('hideZeroCb');
    if (hideZeroCb) {
      hideZeroCb.addEventListener('change', function (e) {
        App.setViewState('hideZero', e.target.checked);
        Router.replace('wallet');
      });
    }

    Utils.qsa('[data-nav]').forEach(function (el) {
      el.addEventListener('click', function () { App.go(el.dataset.nav); });
    });

    var transferBtn = document.getElementById('transferBtn');
    if (transferBtn) transferBtn.addEventListener('click', openTransferModal);

    Utils.qsa('[data-wr-deposit]').forEach(function (b) {
      b.addEventListener('click', function () { App.go('deposit'); });
    });
    Utils.qsa('[data-wr-withdraw]').forEach(function (b) {
      b.addEventListener('click', function () { App.go('withdraw'); });
    });
    Utils.qsa('[data-wr-trade]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.dataset.wrTrade;
        if (t === 'USDT') {
          App.setViewState('tradePair', 'BTC/USDT');
        } else {
          App.setViewState('tradePair', t + '/USDT');
        }
        App.go('trade');
      });
    });

    unsubs.push(Realtime.subscribe(CHANNELS.userWallets(user.id), function () {
      Router.replace('wallet');
    }));
  }

  function unmount() {
    unsubs.forEach(function (u) { try { u(); } catch (e) {} });
    unsubs = [];
    App.destroyChart('walletPie');
  }

  /* ---------------- internals ---------------- */

  function initPie(user) {
    var ctx = document.getElementById('walletPie');
    if (!ctx) return;
    if (typeof Chart === 'undefined') return;
    App.destroyChart('walletPie');

    var prices = priceMap();
    var data = WALLETS.map(function (w) { return walletUSD(user, w, prices); });
    var labels = WALLETS.map(capFirst);
    var colors = ['#1A1F71', '#16A34A', '#E8B04B', '#8B5CF6', '#EC4899'];

    var chart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{ data: data, backgroundColor: colors, borderWidth: 0 }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { font: { size: 11 }, boxWidth: 10 } },
          tooltip: {
            callbacks: {
              label: function (c) { return c.label + ': ' + fmtUSD(c.parsed); }
            }
          }
        }
      }
    });
    App.registerChart('walletPie', chart);
  }

  function openTransferModal() {
    var user = App.getCurrentUser();
    if (!user) return;

    /* Collect all tickers that appear in any wallet with qty > 0. */
    var tickerSet = {};
    WALLETS.forEach(function (w) {
      var holdings = (user.wallets && user.wallets[w]) || {};
      Object.keys(holdings).forEach(function (t) {
        if ((Number(holdings[t]) || 0) > 0) tickerSet[t] = true;
      });
    });
    var tickers = Object.keys(tickerSet).sort();

    Modal.open(
      '<h2>Transfer Funds</h2>'
      + '<p class="sub">Move assets between your wallets instantly</p>'
      + '<div class="form-group"><label>From Wallet</label>'
      +   '<select class="form-control" id="trFrom">'
      +     WALLETS.map(function (w) { return '<option>' + w + '</option>'; }).join('')
      +   '</select>'
      + '</div>'
      + '<div class="form-group"><label>To Wallet</label>'
      +   '<select class="form-control" id="trTo">'
      +     WALLETS.map(function (w) { return '<option>' + w + '</option>'; }).join('')
      +   '</select>'
      + '</div>'
      + '<div class="form-group"><label>Asset</label>'
      +   '<select class="form-control" id="trAsset">'
      +     (tickers.length ? tickers.map(function (t) {
            return '<option>' + esc(t) + '</option>';
          }).join('') : '<option>USDT</option>')
      +   '</select>'
      + '</div>'
      + '<div class="form-group"><label>Amount</label>'
      +   '<input type="number" class="form-control" id="trAmt" placeholder="0.00" step="any">'
      + '</div>'
      + '<button class="btn btn-primary mt-16" type="button" id="confirmTransferBtn">Confirm Transfer</button>'
    );

    /* Default `to` to a different wallet than `from`. */
    var fromSel = document.getElementById('trFrom');
    var toSel = document.getElementById('trTo');
    if (fromSel && toSel) {
      fromSel.value = 'spot';
      toSel.value = 'funding';
      fromSel.addEventListener('change', function () {
        if (toSel.value === fromSel.value) {
          var alt = WALLETS.filter(function (w) { return w !== fromSel.value; })[0];
          if (alt) toSel.value = alt;
        }
      });
    }

    var confirmBtn = document.getElementById('confirmTransferBtn');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', function () {
        confirmTransfer();
      });
    }
  }

  function confirmTransfer() {
    var user = App.getCurrentUser();
    if (!user) return;

    var from = (document.getElementById('trFrom') || {}).value;
    var to = (document.getElementById('trTo') || {}).value;
    var asset = (document.getElementById('trAsset') || {}).value;
    var amt = parseFloat((document.getElementById('trAmt') || {}).value);

    if (from === to) { Toast.error('Cannot transfer to the same wallet'); return; }
    if (!asset) { Toast.error('Select an asset'); return; }
    if (!amt || amt <= 0) { Toast.error('Enter a valid amount'); return; }

    var holding = (user.wallets[from] && user.wallets[from][asset]) || 0;
    if (amt > holding) {
      Toast.error('Insufficient ' + asset + ' in ' + from);
      return;
    }

    var ok = DB.wallets.transfer(user.id, from, to, asset, amt);
    if (!ok) {
      Toast.error('Transfer failed');
      return;
    }

    Modal.close();
    Toast.success('Transferred ' + amt + ' ' + asset + ' from ' + from + ' to ' + to);
    Router.replace('wallet');
  }

  V.wallet = { render: render, mount: mount, unmount: unmount };

})();