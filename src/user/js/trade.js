/* ============================================================
   USER VIEW — TRADE
   ------------------------------------------------------------
   Trading terminal with:
   - Pair selector modal (search all pairs)
   - Live price + change + 24h high/low
   - Chart with 7 timeframes (1m/5m/15m/1h/4h/1d/1w)
   - Order book (8 asks + 8 bids, click to fill price)
   - Buy/Sell toggle
   - Order type: Limit / Market / Stop-Limit / OCO
   - Price / Amount / Total (mutually synced)
   - 25/50/75/100% quick buttons (based on available balance)
   - Validation → confirmation modal → execute

   On successful order:
   - Wallet mutated via DB.wallets.credit/debit
   - Order pushed to orderHistory + tradeHistory (in-memory,
     session only — the mock has no dedicated order table)
   - Balance re-renders
   - Toast confirms
   ============================================================ */

(function () {
  'use strict';

  var V = window.Views = window.Views || {};
  var refreshInterval = null;
  var unsubs = [];

  /* In-memory order + trade history (session only). */
  var orderHistory = [];
  var tradeHistory = [];
  var openOrders  = [];   /* mock: always empty — Limit orders execute instantly */

  /* ---------------- helpers ---------------- */

  function getPrices() {
    var sim = App.getViewState('prices');
    return (Array.isArray(sim) && sim.length) ? sim : window.COINS;
  }

  function currentPair() {
    return App.getViewState('tradePair') || 'BTC/USDT';
  }
  function baseTicker() { return currentPair().split('/')[0]; }
  function quoteTicker() { return currentPair().split('/')[1] || 'USDT'; }

  function currentCoin() {
    var t = baseTicker();
    var list = getPrices();
    for (var i = 0; i < list.length; i++) if (list[i].ticker === t) return list[i];
    return { ticker: t, name: t, color: '#888', price: 1, change: 0 };
  }

  function currentSide()     { return App.getViewState('tradeSide') || 'buy'; }
  function currentType()     { return App.getViewState('tradeType') || 'Limit'; }
  function currentTimeframe(){ return App.getViewState('tradeTimeframe') || '1h'; }

  function availableBalance() {
    var u = App.getCurrentUser();
    if (!u) return 0;
    if (currentSide() === 'buy') {
      var w = u.wallets.spot || {};
      return Number(w.USDT) || 0;
    }
    var w2 = u.wallets.spot || {};
    return Number(w2[baseTicker()]) || 0;
  }

  function capFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  /* ---------------- partials ---------------- */

  function topbarStrip() {
    var c = currentCoin();
    var pair = currentPair();
    var price = Number(c.price) || 0;
    var change = Number(c.change) || 0;
    var high = price * 1.03;
    var low = price * 0.97;
    return ''
      + '<div class="trade-top" style="display:flex;justify-content:space-between;align-items:center;'
      +     'padding:16px;background:rgba(255,255,255,.8);border:1px solid var(--platinum);'
      +     'border-radius:16px;margin-bottom:16px;flex-wrap:wrap;gap:12px">'
      +   '<div id="pairSelectorBtn" style="font-size:18px;font-weight:900;cursor:pointer;'
      +       'display:flex;align-items:center;gap:8px">'
      +     esc(pair)
      +     '<i class="fas fa-chevron-down" style="font-size:12px;color:var(--ts)"></i>'
      +   '</div>'
      +   '<div style="text-align:center">'
      +     '<div id="tradePrice" style="font-size:24px;font-weight:900;color:'
      +       (change >= 0 ? 'var(--success)' : 'var(--error)') + '">$' + fmtPrice(price) + '</div>'
      +     '<div style="font-size:11px;color:var(--ts);font-weight:600">'
      +       '<span id="tradeChange" class="' + (change >= 0 ? 'pos' : 'neg') + '">'
      +         (change >= 0 ? '+' : '') + change.toFixed(2) + '%'
      +       '</span>'
      +     '</div>'
      +   '</div>'
      +   '<div style="font-size:11px;color:var(--ts);font-weight:600;display:flex;gap:16px">'
      +     '<span>24h High: <strong>$' + fmtPrice(high) + '</strong></span>'
      +     '<span>24h Low: <strong>$' + fmtPrice(low) + '</strong></span>'
      +   '</div>'
      + '</div>';
  }

  function chartCard() {
    var tfs = ['1m', '5m', '15m', '1h', '4h', '1d', '1w'];
    var current = currentTimeframe();
    return ''
      + '<div class="card" style="padding:16px">'
      +   '<div style="display:flex;justify-content:space-between;align-items:center;'
      +       'margin-bottom:12px;flex-wrap:wrap;gap:8px">'
      +     '<div class="time-btns" style="display:flex;gap:4px;background:var(--platinum-light);'
      +         'padding:3px;border-radius:10px" id="tfRow">'
      +       tfs.map(function (tf) {
            return '<div class="time-btn ' + (tf === current ? 'active' : '') + '" '
              + 'data-tf="' + esc(tf) + '" '
              + 'style="padding:6px 12px;font-size:11px;font-weight:700;'
              + 'color:var(--ts);border-radius:7px;cursor:pointer">' + esc(tf) + '</div>';
          }).join('')
      +     '</div>'
      +   '</div>'
      +   '<div class="chart-wrap" style="height:320px"><canvas id="tradeChart"></canvas></div>'
      + '</div>';
  }

  function ordersTabsCard() {
    return ''
      + '<div class="card" style="padding:16px">'
      +   '<div class="tabs" style="display:flex;gap:4px;border-bottom:1px solid var(--platinum);'
      +       'margin-bottom:16px;overflow-x:auto" id="orderTabs">'
      +     '<div class="tab active" data-otab="open" style="padding:10px 18px;font-size:13px;'
      +         'font-weight:700;color:var(--ts);cursor:pointer;border-bottom:2px solid transparent">'
      +       'Open Orders (' + openOrders.length + ')</div>'
      +     '<div class="tab" data-otab="history" style="padding:10px 18px;font-size:13px;'
      +         'font-weight:700;color:var(--ts);cursor:pointer">Order History</div>'
      +     '<div class="tab" data-otab="trades" style="padding:10px 18px;font-size:13px;'
      +         'font-weight:700;color:var(--ts);cursor:pointer">Trade History</div>'
      +   '</div>'
      +   '<div id="orderTable">' + renderOrdersTable('open') + '</div>'
      + '</div>';
  }

  function orderBookCard() {
    var c = currentCoin();
    return ''
      + '<div class="order-book" style="background:rgba(255,255,255,.8);'
      +     'border:1px solid var(--platinum);border-radius:16px;padding:14px;'
      +     'font-size:12px;font-weight:600;font-family:\'Courier New\',monospace;'
      +     'margin-bottom:12px">'
      +   '<div style="display:grid;grid-template-columns:1fr 1fr;padding:6px 8px;'
      +       'color:var(--ts);font-size:10px;text-transform:uppercase;font-weight:800;'
      +       'letter-spacing:.5px"><span>Price (USDT)</span><span>Amount (' + esc(baseTicker()) + ')</span></div>'
      +   '<div id="obAsks">' + renderOrderBook('ask') + '</div>'
      +   '<div style="padding:10px;text-align:center;font-size:16px;font-weight:900;'
      +       'color:var(--tp);border-top:1px solid var(--gm);border-bottom:1px solid var(--gm);'
      +       'margin:4px 0">'
      +     '$' + fmtPrice(c.price)
      +     '<span style="font-size:10px;color:var(--ts);font-weight:600;display:block;'
      +         'margin-top:2px">Spread: 0.03%</span>'
      +   '</div>'
      +   '<div id="obBids">' + renderOrderBook('bid') + '</div>'
      + '</div>';
  }

  function orderFormCard() {
    var side = currentSide();
    var type = currentType();
    var base = baseTicker();
    var c = currentCoin();
    var avail = availableBalance();
    return ''
      + '<div class="order-form" style="background:rgba(255,255,255,.8);'
      +     'border:1px solid var(--platinum);border-radius:16px;padding:18px">'
      +   '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;'
      +       'background:var(--platinum-light);padding:3px;border-radius:10px;margin-bottom:14px">'
      +     '<div data-side="buy" style="padding:9px;font-size:13px;font-weight:800;'
      +         'border-radius:7px;cursor:pointer;text-align:center;'
      +         (side === 'buy' ? 'background:var(--success);color:#fff' : 'color:var(--ts)') + '">Buy</div>'
      +     '<div data-side="sell" style="padding:9px;font-size:13px;font-weight:800;'
      +         'border-radius:7px;cursor:pointer;text-align:center;'
      +         (side === 'sell' ? 'background:var(--error);color:#fff' : 'color:var(--ts)') + '">Sell</div>'
      +   '</div>'
      +   '<select id="orderTypeSelect" style="width:100%;padding:10px 12px;'
      +       'background:var(--platinum-light);border-radius:10px;font-size:12px;'
      +       'font-weight:700;margin-bottom:12px;border:1px solid var(--gm)">'
      +     ['Limit', 'Market', 'Stop-Limit', 'OCO'].map(function (t) {
            return '<option ' + (t === type ? 'selected' : '') + '>' + t + '</option>';
          }).join('')
      +   '</select>'
      +   (type !== 'Market' ? priceField(c) : '')
      +   amountField(base)
      +   totalField()
      +   '<div style="font-size:10px;color:var(--ts);margin-top:6px;text-align:right;font-weight:600">'
      +     'Available: ' + (side === 'buy'
                          ? avail.toFixed(2) + ' USDT'
                          : avail.toFixed(4) + ' ' + esc(base))
      +   '</div>'
      +   '<button id="placeOrderBtn" style="margin-top:16px;width:100%;padding:14px;'
      +       'border-radius:12px;font-size:14px;font-weight:800;'
      +       'color:#fff;background:' + (side === 'buy' ? 'var(--success)' : 'var(--error)') + '">'
      +     capFirst(side) + ' ' + esc(base)
      +   '</button>'
      + '</div>';
  }

  function priceField(c) {
    return ''
      + '<div style="margin-bottom:10px">'
      +   '<label style="font-size:10px;font-weight:800;color:var(--ts);text-transform:uppercase;'
      +       'letter-spacing:.5px;margin-bottom:4px;display:block">Price</label>'
      +   '<div style="position:relative">'
      +     '<input type="number" id="orderPrice" placeholder="' + fmtPrice(c.price) + '" '
      +       'step="any" style="width:100%;padding:11px 12px;background:var(--platinum-light);'
      +       'border:1.5px solid transparent;border-radius:10px;font-size:13px;'
      +       'font-weight:700;text-align:right">'
      +     '<span style="position:absolute;right:12px;top:50%;transform:translateY(-50%);'
      +       'font-size:11px;font-weight:700;color:var(--ts)">USDT</span>'
      +   '</div>'
      + '</div>';
  }

  function amountField(base) {
    return ''
      + '<div style="margin-bottom:10px">'
      +   '<label style="font-size:10px;font-weight:800;color:var(--ts);text-transform:uppercase;'
      +       'letter-spacing:.5px;margin-bottom:4px;display:block">Amount</label>'
      +   '<div style="position:relative">'
      +     '<input type="number" id="orderAmount" placeholder="0.00" step="any" '
      +       'style="width:100%;padding:11px 12px;background:var(--platinum-light);'
      +       'border:1.5px solid transparent;border-radius:10px;font-size:13px;'
      +       'font-weight:700;text-align:right">'
      +     '<span style="position:absolute;right:12px;top:50%;transform:translateY(-50%);'
      +       'font-size:11px;font-weight:700;color:var(--ts)">' + esc(base) + '</span>'
      +   '</div>'
      +   '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-top:6px">'
      +     [25, 50, 75, 100].map(function (p) {
            return '<div data-pct="' + p + '" style="padding:5px;background:var(--platinum-light);'
              + 'border-radius:6px;font-size:10px;font-weight:700;color:var(--ts);'
              + 'text-align:center;cursor:pointer;border:1px solid var(--gm)">' + p + '%</div>';
          }).join('')
      +   '</div>'
      + '</div>';
  }

  function totalField() {
    return ''
      + '<div style="margin-bottom:10px">'
      +   '<label style="font-size:10px;font-weight:800;color:var(--ts);text-transform:uppercase;'
      +       'letter-spacing:.5px;margin-bottom:4px;display:block">Total</label>'
      +   '<div style="position:relative">'
      +     '<input type="number" id="orderTotal" placeholder="0.00" step="any" '
      +       'style="width:100%;padding:11px 12px;background:var(--platinum-light);'
      +       'border:1.5px solid transparent;border-radius:10px;font-size:13px;'
      +       'font-weight:700;text-align:right">'
      +     '<span style="position:absolute;right:12px;top:50%;transform:translateY(-50%);'
      +       'font-size:11px;font-weight:700;color:var(--ts)">USDT</span>'
      +   '</div>'
      + '</div>';
  }

  /* ---------------- order book ---------------- */

  function renderOrderBook(side) {
    var c = currentCoin();
    var price = Number(c.price) || 1;
    var rows = [];
    for (var i = 1; i <= 8; i++) {
      var offset = price * 0.001 * i;
      var rowPrice = side === 'ask' ? price + offset : price - offset;
      var amount = (Math.random() * 2 + 0.01).toFixed(4);
      var pct = Math.round(Math.random() * 80 + 20);
      var color = side === 'ask' ? 'var(--error)' : 'var(--success)';
      var align = side === 'ask' ? 'right' : 'right';
      rows.push(
        '<div data-fill-price="' + rowPrice.toFixed(2) + '" '
        + 'style="display:grid;grid-template-columns:1fr 1fr;padding:4px 8px;'
        + 'position:relative;cursor:pointer;font-size:11px;color:' + color + '">'
        +   '<div style="position:absolute;top:0;bottom:0;'
        +     (side === 'ask' ? 'background:var(--error)' : 'background:var(--success)')
        +     ';right:0;opacity:.1;pointer-events:none;width:' + pct + '%"></div>'
        +   '<span>$' + fmtPrice(rowPrice) + '</span>'
        +   '<span style="text-align:' + align + '">' + amount + '</span>'
        + '</div>'
      );
    }
    return rows.join('');
  }

  /* ---------------- orders table ---------------- */

  function renderOrdersTable(tab) {
    var list = tab === 'open' ? openOrders
             : tab === 'history' ? orderHistory
             : tradeHistory;

    if (list.length === 0) {
      var msg = tab === 'open' ? 'No open orders'
              : tab === 'history' ? 'No order history'
              : 'No trade history';
      return '<div class="empty" style="padding:20px"><p>' + msg + '</p></div>';
    }

    return list.slice(0, 20).map(function (o) {
      return ''
        + '<div class="wallet-row">'
        +   '<div class="wr-info">'
        +     '<div class="wr-name">' + esc((o.side || '').toUpperCase()) + ' ' + esc(o.pair || '') + '</div>'
        +     '<div class="wr-bal">'
        +       esc(String(o.amount || 0)) + ' @ $' + fmtPrice(o.price || 0)
        +       (o.fee ? ' · Fee: $' + o.fee.toFixed(2) : '')
        +       (o.date ? ' · ' + esc(o.date) : '')
        +     '</div>'
        +   '</div>'
        +   (tab === 'open'
            ? '<button class="wr-btn" data-cancel-order="' + esc(o.id) + '">Cancel</button>'
            : '<span class="badge success">' + esc(o.status || 'Filled') + '</span>')
        + '</div>';
    }).join('');
  }

  /* ---------------- view module ---------------- */

  function render() {
    return topbarStrip()
      + '<div style="display:grid;grid-template-columns:1fr;gap:16px">'
      +   '<div>' + chartCard() + ordersTabsCard() + '</div>'
      +   '<div>' + orderBookCard() + orderFormCard() + '</div>'
      + '</div>';
  }

  function mount() {
    /* ------- pair selector ------- */
    var pairBtn = document.getElementById('pairSelectorBtn');
    if (pairBtn) pairBtn.addEventListener('click', openPairSelector);

    /* ------- timeframe buttons ------- */
    Utils.qsa('[data-tf]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.setViewState('tradeTimeframe', btn.dataset.tf);
        Utils.qsa('[data-tf]').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        initChart(btn.dataset.tf);
      });
    });

    /* ------- order tabs ------- */
    Utils.qsa('[data-otab]').forEach(function (tabEl) {
      tabEl.addEventListener('click', function () {
        Utils.qsa('[data-otab]').forEach(function (t) { t.classList.remove('active'); });
        tabEl.classList.add('active');
        var container = document.getElementById('orderTable');
        if (container) container.innerHTML = renderOrdersTable(tabEl.dataset.otab);
        bindCancelButtons();
      });
    });

    /* ------- side toggle ------- */
    Utils.qsa('[data-side]').forEach(function (el) {
      el.addEventListener('click', function () {
        App.setViewState('tradeSide', el.dataset.side);
        Router.replace('trade');
      });
    });

    /* ------- order type select ------- */
    var typeSel = document.getElementById('orderTypeSelect');
    if (typeSel) {
      typeSel.addEventListener('change', function (e) {
        App.setViewState('tradeType', e.target.value);
        Router.replace('trade');
      });
    }

    /* ------- price / amount / total sync ------- */
    var priceInp = document.getElementById('orderPrice');
    var amtInp   = document.getElementById('orderAmount');
    var totInp   = document.getElementById('orderTotal');

    function calcTotal() {
      var price = parseFloat(priceInp && priceInp.value) || currentCoin().price || 0;
      var amt = parseFloat(amtInp && amtInp.value) || 0;
      if (totInp) totInp.value = (amt * price).toFixed(2);
    }
    function calcAmount() {
      var price = parseFloat(priceInp && priceInp.value) || currentCoin().price || 0;
      var tot = parseFloat(totInp && totInp.value) || 0;
      if (amtInp && price > 0) amtInp.value = (tot / price).toFixed(6);
    }

    if (amtInp) amtInp.addEventListener('input', calcTotal);
    if (totInp) totInp.addEventListener('input', calcAmount);
    if (priceInp) priceInp.addEventListener('input', calcTotal);

    /* ------- % quick buttons ------- */
    Utils.qsa('[data-pct]').forEach(function (el) {
      el.addEventListener('click', function () {
        var pct = Number(el.dataset.pct) || 0;
        var price = parseFloat(priceInp && priceInp.value) || currentCoin().price || 1;
        var avail = availableBalance();
        var amt;
        if (currentSide() === 'buy') {
          amt = (avail * (pct / 100)) / price;
        } else {
          amt = avail * (pct / 100);
        }
        if (amtInp) amtInp.value = amt.toFixed(6);
        calcTotal();
      });
    });

    /* ------- order book click → fill price ------- */
    bindOrderBookClicks();

    /* ------- place order ------- */
    var placeBtn = document.getElementById('placeOrderBtn');
    if (placeBtn) placeBtn.addEventListener('click', placeOrder);

    /* ------- cancel buttons in orders table ------- */
    bindCancelButtons();

    /* ------- initial chart ------- */
    initChart(currentTimeframe());

    /* ------- live refresh ------- */
    refreshInterval = setInterval(refreshLive, 2500);
  }

  function unmount() {
    if (refreshInterval) {
      clearInterval(refreshInterval);
      refreshInterval = null;
    }
    unsubs.forEach(function (u) { try { u(); } catch (e) {} });
    unsubs = [];
    App.destroyChart('tradeChart');
  }

  /* ---------------- internals ---------------- */

  function bindOrderBookClicks() {
    Utils.qsa('[data-fill-price]').forEach(function (row) {
      if (row.dataset.bound === '1') return;
      row.dataset.bound = '1';
      row.addEventListener('click', function () {
        var p = row.dataset.fillPrice;
        var inp = document.getElementById('orderPrice');
        if (inp && currentType() !== 'Market') {
          inp.value = p;
          var amtInp = document.getElementById('orderAmount');
          var totInp = document.getElementById('orderTotal');
          var amt = parseFloat(amtInp && amtInp.value) || 0;
          if (totInp) totInp.value = (amt * parseFloat(p)).toFixed(2);
        }
      });
    });
  }

  function bindCancelButtons() {
    Utils.qsa('[data-cancel-order]').forEach(function (btn) {
      if (btn.dataset.bound === '1') return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var id = btn.dataset.cancelOrder;
        openOrders = openOrders.filter(function (o) { return o.id !== id; });
        Toast.info('Order canceled');
        Router.replace('trade');
      });
    });
  }

  function refreshLive() {
    var c = currentCoin();
    var priceEl = document.getElementById('tradePrice');
    var changeEl = document.getElementById('tradeChange');
    if (priceEl) priceEl.textContent = '$' + fmtPrice(c.price);
    if (changeEl) {
      changeEl.textContent = (c.change >= 0 ? '+' : '') + c.change.toFixed(2) + '%';
      changeEl.className = c.change >= 0 ? 'pos' : 'neg';
    }
    var asks = document.getElementById('obAsks');
    var bids = document.getElementById('obBids');
    if (asks) { asks.innerHTML = renderOrderBook('ask'); bindOrderBookClicks(); }
    if (bids) { bids.innerHTML = renderOrderBook('bid'); bindOrderBookClicks(); }
  }

  function initChart(tf) {
    var ctx = document.getElementById('tradeChart');
    if (!ctx) return;
    if (typeof Chart === 'undefined') return;

    App.destroyChart('tradeChart');

    var coin = currentCoin();
    var base = coin.price || 1;
    var points = tf === '1m' ? 60
               : tf === '5m' ? 60
               : tf === '15m' ? 48
               : tf === '1h' ? 48
               : tf === '4h' ? 42
               : tf === '1d' ? 30
               : 12;

    var labels = [], data = [];
    var last = base * 0.95;
    for (var i = points; i > 0; i--) {
      last += (Math.random() - 0.48) * base * 0.01;
      labels.push(String(i));
      data.push(last);
    }

    var chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [{
          label: baseTicker(),
          data: data,
          borderColor: '#1A1F71',
          backgroundColor: 'rgba(26,31,113,.06)',
          fill: true,
          tension: 0.3,
          pointRadius: 0,
          borderWidth: 1.5
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { grid: { display: false }, ticks: { callback: function (v) { return '$' + v.toFixed(0); } } },
          x: { grid: { display: false }, ticks: { display: false } }
        }
      }
    });

    App.registerChart('tradeChart', chart);
  }

  /* ---------------- pair selector ---------------- */

  function openPairSelector() {
    var prices = getPrices();
    var listHTML = prices.map(function (c) {
      return ''
        + '<div data-pair="' + esc(c.ticker) + '" style="padding:12px 16px;'
        +   'display:flex;justify-content:space-between;align-items:center;'
        +   'cursor:pointer;border-bottom:1px solid var(--gl)">'
        +   '<div style="display:flex;align-items:center;gap:10px">'
        +     '<div style="width:30px;height:30px;border-radius:50%;display:flex;'
        +       'align-items:center;justify-content:center;font-size:11px;'
        +       'font-weight:800;color:#fff;background:' + esc(c.color) + '">'
        +       esc(c.ticker.charAt(0)) + '</div>'
        +     '<div>'
        +       '<div style="font-size:13px;font-weight:700">' + esc(c.name) + '</div>'
        +       '<div style="font-size:11px;color:var(--ts)">' + esc(c.ticker) + '/USDT</div>'
        +     '</div>'
        +   '</div>'
        +   '<div style="text-align:right">'
        +     '<div style="font-size:12px;font-weight:700">$' + fmtPrice(c.price) + '</div>'
        +     '<div style="font-size:11px;font-weight:600;color:'
        +       (c.change >= 0 ? 'var(--success)' : 'var(--error)') + '">'
        +       (c.change >= 0 ? '+' : '') + c.change.toFixed(2) + '%'
        +     '</div>'
        +   '</div>'
        + '</div>';
    }).join('');

    Modal.open(
      '<h2>Select Trading Pair</h2>'
      + '<div id="pairList" style="max-height:440px;overflow-y:auto;margin-top:12px">' + listHTML + '</div>'
    );

    Utils.qsa('[data-pair]').forEach(function (row) {
      row.addEventListener('click', function () {
        App.setViewState('tradePair', row.dataset.pair + '/USDT');
        Modal.close();
        Router.replace('trade');
      });
    });
  }

  /* ---------------- place order flow ---------------- */

  function placeOrder() {
    var user = App.getCurrentUser();
    if (!user) return;

    var priceInp = document.getElementById('orderPrice');
    var amtInp   = document.getElementById('orderAmount');
    var coin = currentCoin();

    var price = currentType() === 'Market'
      ? coin.price
      : (parseFloat(priceInp && priceInp.value) || 0);
    var amount = parseFloat(amtInp && amtInp.value) || 0;

    if (!price || price <= 0) {
      Toast.error('Enter a valid price');
      return;
    }
    if (!amount || amount <= 0) {
      Toast.error('Enter a valid amount');
      return;
    }

    var total = price * amount;

    if (currentSide() === 'buy') {
      var avail = (user.wallets.spot && user.wallets.spot.USDT) || 0;
      if (total > avail) {
        Toast.error('Insufficient USDT balance');
        return;
      }
    } else {
      var have = (user.wallets.spot && user.wallets.spot[baseTicker()]) || 0;
      if (amount > have) {
        Toast.error('Insufficient ' + baseTicker() + ' balance');
        return;
      }
    }

    /* Confirmation modal */
    var side = currentSide();
    Modal.open(
      '<h2>Confirm Order</h2>'
      + '<p class="sub">Review your order before placing</p>'
      + '<div class="profile-section">'
      +   '<div class="profile-row"><span class="pr-label">Pair</span><span class="pr-value">' + esc(currentPair()) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Side</span><span class="pr-value ' + (side === 'buy' ? 'pos' : 'neg') + '">' + side.toUpperCase() + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Type</span><span class="pr-value">' + esc(currentType()) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Price</span><span class="pr-value">$' + fmtPrice(price) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Amount</span><span class="pr-value">' + amount + ' ' + esc(baseTicker()) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Total</span><span class="pr-value">' + fmtUSD(total) + '</span></div>'
      + '</div>'
      + '<div style="display:flex;gap:10px;margin-top:16px">'
      +   '<button class="btn btn-secondary" type="button" data-modal-close>Cancel</button>'
      +   '<button class="btn ' + (side === 'buy' ? 'btn-success' : 'btn-danger') + '" type="button" id="confirmOrderBtn">Confirm</button>'
      + '</div>'
    );

    var confirmBtn = document.getElementById('confirmOrderBtn');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', function () {
        executeOrder(price, amount);
      });
    }
  }

  function executeOrder(price, amount) {
    var user = App.getCurrentUser();
    if (!user) return;
    var base = baseTicker();
    var total = price * amount;
    var side = currentSide();

    var tx;
    if (side === 'buy') {
      /* Debit USDT, credit base asset */
      tx = DB.wallets.debit(user.id, 'spot', 'USDT', total, 'Buy ' + amount + ' ' + base + ' @ ' + fmtPrice(price), 'order');
      if (!tx) { Toast.error('Insufficient USDT balance'); return; }
      DB.wallets.credit(user.id, 'spot', base, amount, 'Buy ' + amount + ' ' + base + ' @ ' + fmtPrice(price), 'order');
    } else {
      /* Debit base, credit USDT */
      tx = DB.wallets.debit(user.id, 'spot', base, amount, 'Sell ' + amount + ' ' + base + ' @ ' + fmtPrice(price), 'order');
      if (!tx) { Toast.error('Insufficient ' + base + ' balance'); return; }
      DB.wallets.credit(user.id, 'spot', 'USDT', total, 'Sell ' + amount + ' ' + base + ' @ ' + fmtPrice(price), 'order');
    }

    var order = {
      id: 'ord_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      pair: currentPair(),
      side: side,
      type: currentType(),
      price: price,
      amount: amount,
      filled: amount,
      status: 'Filled',
      date: Fmt.now()
    };
    orderHistory.unshift(order);
    tradeHistory.unshift(Object.assign({}, order, { fee: total * 0.001 }));

    Modal.close();
    Toast.success('Order placed successfully');
    Router.replace('trade');
  }

  /* ---------------- registration ---------------- */

  V.trade = { render: render, mount: mount, unmount: unmount };

})();