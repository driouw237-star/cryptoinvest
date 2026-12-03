/* ============================================================
   USER VIEW — DASHBOARD
   ------------------------------------------------------------
   Top-of-app landing view. Composite of:
   - Greeting (time-based)
   - Total balance (5 wallets) with hide/show
   - Current investment value + PnL
   - Quick actions (Deposit / Withdraw / Buy / Refer)
   - Portfolio performance chart (1D / 1W / 1M / 1Y / All)
   - Watchlist (live prices)
   - Recent 5 transactions
   - Invest footer banner

   Live-update channels subscribed on mount:
   - user:<id>:wallets   → refresh balance + investments
   - user:<id>:transactions → refresh recent tx

   Both subscriptions are released in unmount().
   ============================================================ */

(function () {
  'use strict';

  var V = window.Views = window.Views || {};
  var unsubs = [];

  /* ---------------- helpers ---------------- */

  function greeting() {
    var h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }

  function getPrices() {
    var sim = App.getViewState('prices');
    return (Array.isArray(sim) && sim.length) ? sim : window.COINS;
  }

  function priceMap() {
    var out = {};
    getPrices().forEach(function (c) { out[c.ticker] = c.price; });
    return out;
  }

  function totalBalance(user) {
    return Models.getTotalBalance(user, priceMap());
  }

  function investments(user) {
    return Models.computeInvestments(user, priceMap());
  }

  /* ---------------- partials ---------------- */

  function welcomeBanner(user) {
    var visible = user.balanceVisible !== false;
    var total = totalBalance(user);
    return ''
      + '<div class="welcome-banner">'
      +   '<div class="wb-text">'
      +     '<h2>' + esc(greeting()) + ', ' + esc((user.name || 'trader').split(' ')[0]) + '</h2>'
      +     '<p>Here is your financial summary for today</p>'
      +   '</div>'
      +   '<div class="wb-balance" id="balanceCard" role="button" tabindex="0">'
      +     '<span>Total Balance</span>'
      +     '<h3>' + (visible ? fmtUSD(total) : '****')
      +       '<i class="fas ' + (visible ? 'fa-eye' : 'fa-eye-slash') + ' eye-btn" id="toggleBalanceBtn"></i>'
      +     '</h3>'
      +     '<div class="wb-change"><i class="fas fa-arrow-up"></i> +2.5% (+$2,150.00) today</div>'
      +   '</div>'
      + '</div>';
  }

  function investCta(user) {
    var visible = user.balanceVisible !== false;
    var inv = investments(user);
    var pnlSign = inv.pnl >= 0 ? '+' : '';
    return ''
      + '<div class="invest-cta">'
      +   '<div class="invest-cta-info">'
      +     '<div class="ic-label">My Current Investment</div>'
      +     '<div class="ic-value">' + (visible ? fmtUSD(inv.current) : '****') + '</div>'
      +     '<div class="ic-sub ' + (inv.pnl >= 0 ? 'up' : 'down') + '">'
      +       '<i class="fas fa-arrow-' + (inv.pnl >= 0 ? 'up' : 'down') + '"></i> '
      +       pnlSign + fmtUSD(inv.pnl) + ' (' + pnlSign + inv.pct.toFixed(2) + '%) all time'
      +     '</div>'
      +     '<div style="font-size:11px;color:rgba(255,255,255,.6);font-weight:600;margin-top:8px">'
      +       'Total invested: ' + fmtUSD(inv.invested)
      +     '</div>'
      +   '</div>'
      +   '<button class="invest-btn-large" id="investNowBtn">'
      +     '<i class="fas fa-rocket"></i> Make an Investment'
      +   '</button>'
      + '</div>';
  }

  function quickActions() {
    return ''
      + '<div class="quick-actions">'
      +   '<div class="qa-btn" data-nav="deposit"><div class="qa-icon"><i class="fas fa-arrow-down"></i></div><span>Deposit</span></div>'
      +   '<div class="qa-btn" data-nav="withdraw"><div class="qa-icon"><i class="fas fa-arrow-up"></i></div><span>Withdraw</span></div>'
      +   '<div class="qa-btn" data-nav="buy"><div class="qa-icon"><i class="fas fa-cart-shopping"></i></div><span>Buy Crypto</span></div>'
      +   '<div class="qa-btn" data-nav="referral"><div class="qa-icon"><i class="fas fa-gift"></i></div><span>Refer &amp; Earn</span></div>'
      + '</div>';
  }

  function portfolioCard() {
    return ''
      + '<div class="card">'
      +   '<div class="card-header">'
      +     '<h3>Portfolio Performance</h3>'
      +     '<span style="color:var(--success);font-weight:700;font-size:12px">+9.16% this month</span>'
      +   '</div>'
      +   '<div class="chart-controls">'
      +     '<div class="time-btns" id="dashTimeBtns">'
      +       '<div class="time-btn active" data-range="1D">1D</div>'
      +       '<div class="time-btn" data-range="1W">1W</div>'
      +       '<div class="time-btn" data-range="1M">1M</div>'
      +       '<div class="time-btn" data-range="1Y">1Y</div>'
      +       '<div class="time-btn" data-range="All">All</div>'
      +     '</div>'
      +   '</div>'
      +   '<div class="chart-wrap"><canvas id="dashChart"></canvas></div>'
      + '</div>';
  }

  function watchlistCard(user) {
    var prices = getPrices();
    var list = user.watchlist || [];
    var watched = prices.filter(function (c) { return list.indexOf(c.ticker) >= 0; });

    if (watched.length === 0) {
      return ''
        + '<div class="card">'
        +   '<div class="card-header"><h3>Watchlist</h3><span class="link" data-nav="markets">Add Coins</span></div>'
        +   '<div class="empty"><i class="fas fa-star"></i><p>No coins in watchlist</p></div>'
        + '</div>';
    }

    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Watchlist</h3><span class="link" data-nav="markets">Edit</span></div>'
      +   watched.map(function (c) {
          return ''
            + '<div class="wallet-row">'
            +   '<div class="wr-asset" data-trade-ticker="' + esc(c.ticker) + '" style="cursor:pointer">'
            +     '<div class="mkt-icon" style="background:' + esc(c.color) + '">' + esc(c.ticker.charAt(0)) + '</div>'
            +     '<div class="wr-info">'
            +       '<div class="wr-name">' + esc(c.name) + '</div>'
            +       '<div class="wr-bal">' + esc(c.ticker) + '</div>'
            +     '</div>'
            +   '</div>'
            +   '<div style="text-align:right;flex:1;min-width:0">'
            +     '<div class="wr-value" data-price-ticker="' + esc(c.ticker) + '">$' + fmtPrice(c.price) + '</div>'
            +     '<div class="wr-bal ' + (c.change >= 0 ? 'pos' : 'neg') + '" data-change-ticker="' + esc(c.ticker) + '">'
            +       (c.change >= 0 ? '+' : '') + c.change.toFixed(2) + '%'
            +     '</div>'
            +   '</div>'
            +   '<i class="fas fa-star star active" data-watch-toggle="' + esc(c.ticker) + '" style="margin-left:12px;cursor:pointer"></i>'
            + '</div>';
        }).join('')
      + '</div>';
  }

  function recentTxCard(user) {
    var txs = (user.transactions || []).slice(0, 5);
    if (txs.length === 0) {
      return ''
        + '<div class="card">'
        +   '<div class="card-header"><h3>Recent Transactions</h3></div>'
        +   '<div class="empty"><i class="fas fa-receipt"></i><p>No transactions yet</p></div>'
        + '</div>';
    }
    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Recent Transactions</h3><span class="link" data-nav="wallet">View All</span></div>'
      +   txs.map(function (t) {
          var isIn = t.amount > 0;
          var iconClass = t.type === 'deposit' ? 'fa-arrow-down'
            : t.type === 'withdrawal' ? 'fa-arrow-up'
            : t.type === 'order' ? 'fa-chart-line'
            : t.type === 'payout' ? 'fa-coins'
            : t.type === 'referral' ? 'fa-gift'
            : 'fa-coins';
          return ''
            + '<div class="wallet-row" data-tx-id="' + esc(t.id) + '" style="cursor:pointer">'
            +   '<div class="wr-asset">'
            +     '<div class="qa-icon" style="background:' + (isIn ? 'rgba(22,163,74,.1)' : 'rgba(220,38,38,.1)') + ';color:' + (isIn ? 'var(--success)' : 'var(--error)') + '">'
            +       '<i class="fas ' + iconClass + '"></i>'
            +     '</div>'
            +     '<div class="wr-info">'
            +       '<div class="wr-name">' + esc(capFirst(t.type)) + ' ' + esc(t.asset) + '</div>'
            +       '<div class="wr-bal">' + esc(t.date) + '</div>'
            +     '</div>'
            +   '</div>'
            +   '<div class="wr-value ' + (isIn ? 'pos' : 'neg') + '">'
            +     (isIn ? '+' : '') + fmtUSD(t.value)
            +   '</div>'
            + '</div>';
        }).join('')
      + '</div>';
  }

  function investFooter() {
    return ''
      + '<div class="footer-invest">'
      +   '<div>'
      +     '<h4><i class="fas fa-chart-line" style="color:var(--gold);margin-right:8px"></i>Invest in cryptocurrency now for a better future</h4>'
      +     '<p>Grow your wealth with professional crypto investment plans.</p>'
      +     '<div class="limits">'
      +       '<div class="limit-item"><span>Minimum</span><strong>$1,000</strong></div>'
      +       '<div class="limit-item"><span>Maximum</span><strong>$1,000,000</strong></div>'
      +     '</div>'
      +   '</div>'
      +   '<button class="btn-invest" data-nav="invest"><i class="fas fa-arrow-right"></i> Invest Now</button>'
      + '</div>';
  }

  function capFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  /* ---------------- view module ---------------- */

  function render() {
    var user = App.getCurrentUser();
    if (!user) return '';
    return welcomeBanner(user)
      + investCta(user)
      + quickActions()
      + portfolioCard()
      + watchlistCard(user)
      + recentTxCard(user)
      + investFooter();
  }

  function mount() {
    var user = App.getCurrentUser();
    if (!user) return;

    /* ------- chart ------- */
    initChart('1D');

    /* ------- time range buttons ------- */
    var btns = Utils.qsa('#dashTimeBtns .time-btn');
    btns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        btns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        initChart(btn.dataset.range || '1D');
      });
    });

    /* ------- hide/show balance ------- */
    var toggleBtn = document.getElementById('toggleBalanceBtn');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var u = App.getCurrentUser();
        if (!u) return;
        DB.users.update(u.id, { balanceVisible: u.balanceVisible === false });
        Router.replace('dashboard');
      });
    }

    /* ------- navigation triggers ------- */
    Utils.qsa('[data-nav]').forEach(function (el) {
      el.addEventListener('click', function () { App.go(el.dataset.nav); });
    });

    /* ------- invest button ------- */
    var investBtn = document.getElementById('investNowBtn');
    if (investBtn) investBtn.addEventListener('click', function () { App.go('invest'); });

    /* ------- watchlist star toggle ------- */
    Utils.qsa('[data-watch-toggle]').forEach(function (star) {
      star.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleWatch(star.dataset.watchToggle);
      });
    });

    /* ------- click a watchlist row → trade ------- */
    Utils.qsa('[data-trade-ticker]').forEach(function (el) {
      el.addEventListener('click', function () {
        App.setViewState('tradePair', el.dataset.tradeTicker + '/USDT');
        App.go('trade');
      });
    });

    /* ------- click a recent tx → detail modal ------- */
    Utils.qsa('[data-tx-id]').forEach(function (el) {
      el.addEventListener('click', function () {
        openTxDetail(el.dataset.txId);
      });
    });

    /* ------- live updates ------- */
    unsubs.push(Realtime.subscribe(CHANNELS.userWallets(user.id), function () {
      Router.replace('dashboard');
    }));
    unsubs.push(Realtime.subscribe(CHANNELS.userTx(user.id), function () {
      Router.replace('dashboard');
    }));
    unsubs.push(Realtime.subscribe(CHANNELS.userNotif(user.id), function () {
      /* Badge updates happen in App.refreshShell. No re-render needed. */
    }));
  }

  function unmount() {
    unsubs.forEach(function (u) { try { u(); } catch (e) {} });
    unsubs = [];
    App.destroyChart('dashChart');
  }

  /* ---------------- internals ---------------- */

  function initChart(range) {
    var ctx = document.getElementById('dashChart');
    if (!ctx) return;
    if (typeof Chart === 'undefined') return;

    App.destroyChart('dashChart');

    var points, labels = [], data = [];
    var now = Date.now();
    var base = 80000;

    if (range === '1D')        { points = 24; }
    else if (range === '1W')   { points = 7; }
    else if (range === '1M')   { points = 30; }
    else if (range === '1Y')   { points = 12; }
    else                        { points = 20; }

    for (var i = points; i > 0; i--) {
      var d = new Date(now - i * 86400000);
      if (range === '1D') {
        var h = new Date(now - i * 3600000);
        labels.push(h.getHours() + ':00');
      } else if (range === '1Y') {
        labels.push(d.toLocaleDateString('en', { month: 'short' }));
      } else {
        labels.push(d.toLocaleDateString('en', { month: 'short', day: 'numeric' }));
      }
      data.push(base + Math.random() * 10000 + (i * 150));
    }

    var chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [{
          label: 'Portfolio',
          data: data,
          borderColor: '#1A1F71',
          backgroundColor: 'rgba(26,31,113,.08)',
          fill: true,
          tension: 0.4,
          pointRadius: 3,
          pointBackgroundColor: '#E8B04B',
          pointBorderColor: '#1A1F71',
          borderWidth: 1.5
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0A0E2A',
            callbacks: { label: function (c) { return '$' + c.parsed.y.toFixed(2); } }
          }
        },
        scales: {
          y: {
            beginAtZero: false,
            grid: { display: false },
            ticks: { callback: function (v) { return '$' + (v / 1000).toFixed(0) + 'k'; } }
          },
          x: { grid: { display: false } }
        }
      }
    });

    App.registerChart('dashChart', chart);
  }

  function toggleWatch(ticker) {
    var u = App.getCurrentUser();
    if (!u) return;
    var list = (u.watchlist || []).slice();
    var i = list.indexOf(ticker);
    if (i >= 0) list.splice(i, 1); else list.push(ticker);
    DB.users.update(u.id, { watchlist: list });
    Router.replace('dashboard');
  }

  function openTxDetail(txId) {
    var u = App.getCurrentUser();
    if (!u) return;
    var tx = (u.transactions || []).filter(function (t) { return t.id === txId; })[0];
    if (!tx) return;
    var isIn = tx.amount > 0;
    Modal.open(
      '<h2>Transaction Details</h2>'
      + '<div class="profile-section">'
      +   '<div class="profile-row"><span class="pr-label">Transaction ID</span><span class="pr-value mono" style="font-size:11px">' + esc(tx.id.toUpperCase()) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Type</span><span class="pr-value">' + esc(tx.type.toUpperCase()) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Asset</span><span class="pr-value">' + esc(tx.asset) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Amount</span><span class="pr-value">' + esc(String(tx.amount)) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Value</span><span class="pr-value ' + (isIn ? 'pos' : 'neg') + '">' + fmtUSD(tx.value) + '</span></div>'
      +   (tx.note ? '<div class="profile-row"><span class="pr-label">Note</span><span class="pr-value">' + esc(tx.note) + '</span></div>' : '')
      +   '<div class="profile-row"><span class="pr-label">Status</span><span class="pr-value badge ' + statusBadgeClass(tx.status) + '">' + esc(tx.status) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Date</span><span class="pr-value">' + esc(tx.date) + '</span></div>'
      + '</div>'
    );
  }

  function statusBadgeClass(status) {
    if (status === 'Completed' || status === 'Filled' || status === 'Approved') return 'success';
    if (status === 'Pending') return 'warn';
    if (status === 'Failed' || status === 'Rejected') return 'error';
    return 'info';
  }

  V.dashboard = { render: render, mount: mount, unmount: unmount };

})();