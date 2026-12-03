/* ============================================================
   USER VIEW — BUY CRYPTO
   ------------------------------------------------------------
   Two-step flow controlled by App.viewState.buyCoin:

   Step 1 (coin picker):
     - List all 14 coins with price + 24h change
     - Click Buy → sets buyCoin, navigates to buy-payment

   Step 2 (payment + amount):
     - Coin header with live price
     - 12 payment methods as cards
     - USD input with live coin conversion
     - Quick amounts ($50 / $100 / $250 / $500)
     - 2% processing fee display
     - Confirm → credits spot wallet, adds holdings, logs a deposit tx

   Fee: 2% (from constants.settings.buyCryptoFee, but hard-coded
   here as 0.02 for the display calc).
   ============================================================ */

(function () {
  'use strict';

  var V = window.Views = window.Views || {};

  var FEE_RATE = 0.02;

  /* ---------------- helpers ---------------- */

  function getPrices() {
    var sim = App.getViewState('prices');
    return (Array.isArray(sim) && sim.length) ? sim : window.COINS;
  }

  function coinFor(ticker) {
    var list = getPrices();
    for (var i = 0; i < list.length; i++) if (list[i].ticker === ticker) return list[i];
    return null;
  }

  function findPayMethod(id) {
    var methods = window.BUY_PAYMENT_METHODS || [];
    for (var i = 0; i < methods.length; i++) if (methods[i].id === id) return methods[i];
    return null;
  }

  function capFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  function currentCoin() {
    var t = App.getViewState('buyCoin');
    return t ? coinFor(t) : null;
  }

  function currentPay() {
    var id = App.getViewState('buyPayMethod');
    return id ? findPayMethod(id) : null;
  }

  function currentAmount() {
    var v = App.getViewState('buyAmount');
    var n = parseFloat(v);
    return isFinite(n) && n > 0 ? n : 0;
  }

  /* ---------------- step 1: coin picker ---------------- */

  function coinListCard() {
    var prices = getPrices();
    return ''
      + '<div class="info-box"><i class="fas fa-lightbulb"></i><span>'
      +   'Buy crypto instantly with Cash App, Apple Pay, PayPal, bank transfer, '
      +   'Revolut, SEPA, and more. Minimum purchase: <strong>$10</strong>.'
      + '</span></div>'
      + '<div class="card">'
      +   '<div class="card-header">'
      +     '<h3>Choose a Coin to Buy</h3>'
      +     '<span style="font-size:12px;color:var(--ts);font-weight:600">' + prices.length + ' assets</span>'
      +   '</div>'
      +   prices.map(function (c) {
          var changeClass = c.change >= 0 ? 'pos' : 'neg';
          return ''
            + '<div style="display:flex;align-items:center;gap:12px;padding:14px;'
            + 'border-bottom:1px solid var(--gl)">'
            +   '<div class="mkt-icon" style="background:' + esc(c.color) + ';width:38px;height:38px;font-size:14px">'
            +     esc(c.ticker.charAt(0)) + '</div>'
            +   '<div style="flex:1;min-width:0">'
            +     '<div class="wr-name">' + esc(c.name)
            +       '<span style="font-size:9px;padding:1px 5px;background:var(--platinum-light);'
            +       'color:var(--ts);border-radius:4px;font-weight:700;margin-left:4px">'
            +       esc(c.cat) + '</span></div>'
            +     '<div class="wr-bal">' + esc(c.ticker) + ' • $' + fmtPrice(c.price)
            +       ' <span class="' + changeClass + '">'
            +       (c.change >= 0 ? '+' : '') + c.change.toFixed(2) + '%</span></div>'
            +   '</div>'
            +   '<button class="btn btn-gold" type="button" '
            +     'style="width:auto;padding:9px 20px;border-radius:999px;font-size:12px;font-weight:800" '
            +     'data-buy-ticker="' + esc(c.ticker) + '">Buy</button>'
            + '</div>';
        }).join('')
      + '</div>';
  }

  /* ---------------- step 2: payment + amount ---------------- */

  function paymentMethodGrid() {
    var sel = App.getViewState('buyPayMethod');
    var methods = window.BUY_PAYMENT_METHODS || [];
    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Select Payment Method</h3></div>'
      +   '<div class="method-grid">'
      +     methods.map(function (m) {
            var selected = m.id === sel;
            return ''
              + '<div class="method-card ' + (selected ? 'selected' : '') + '" '
              +     'data-pay-method="' + esc(m.id) + '">'
              +   '<div class="method-icon" style="background:' + esc(m.color) + '">'
              +     '<i class="fas ' + esc(m.icon) + '"></i></div>'
              +   '<div class="method-name">' + esc(m.name) + '</div>'
              + '</div>';
          }).join('')
      +   '</div>'
      + '</div>';
  }

  function amountCard(coin) {
    var selPay = currentPay();
    var amt = currentAmount();
    var qty = (coin && amt > 0) ? amt / coin.price : 0;
    var fee = amt * FEE_RATE;

    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Enter Amount</h3></div>'
      +   '<div class="form-group">'
      +     '<label>You Pay (USD)</label>'
      +     '<input type="number" class="form-control" id="buyUsdInput" '
      +       'placeholder="100.00" step="any" value="' + (amt > 0 ? amt : '') + '">'
      +   '</div>'
      +   '<div style="margin-bottom:16px;display:grid;grid-template-columns:repeat(4,1fr);gap:8px">'
      +     [50, 100, 250, 500].map(function (v) {
            return '<div data-quick="' + v + '" style="padding:10px 4px;font-size:12px;'
              + 'background:var(--platinum-light);border-radius:10px;font-weight:700;'
              + 'text-align:center;cursor:pointer;border:1px solid var(--gm)">$' + v + '</div>';
          }).join('')
      +   '</div>'
      +   '<div class="profile-row"><span class="pr-label">Payment Method</span>'
      +     '<span class="pr-value">' + (selPay ? esc(selPay.name) : 'Not selected') + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Processing Fee (2%)</span>'
      +     '<span class="pr-value">' + fmtUSD(fee) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">You Receive</span>'
      +     '<span class="pr-value pos">'
      +       (qty > 0 ? qty.toFixed(6) + ' ' + esc(coin.ticker) : '0.000000 ' + esc(coin.ticker))
      +     '</span></div>'
      +   '<button class="btn btn-gold mt-16" type="button" id="confirmBuyBtn">'
      +     'Confirm Purchase</button>'
      +   '<button class="btn btn-secondary mt-16" type="button" id="backToCoinsBtn">'
      +     '<i class="fas fa-arrow-left"></i> Back to Coins</button>'
      + '</div>';
  }

  /* ---------------- view module ---------------- */

  function render() {
    var current = Router.current();
    var step = (current.params && current.params.step) || 'picker';

    if (step === 'payment') {
      var coin = currentCoin();
      if (!coin) {
        return '<div class="empty"><p>Select a coin first</p>'
          + '<button class="btn btn-primary mt-16" data-back-btn>Back</button></div>';
      }
      var header = ''
        + '<div class="card">'
        +   '<div style="display:flex;align-items:center;gap:14px;margin-bottom:4px">'
        +     '<div class="mkt-icon" style="background:' + esc(coin.color) + ';width:52px;height:52px;font-size:20px">'
        +       esc(coin.ticker.charAt(0)) + '</div>'
        +     '<div>'
        +       '<div style="font-size:18px;font-weight:900">' + esc(coin.name) + '</div>'
        +       '<div style="font-size:12px;color:var(--ts);font-weight:600">'
        +         esc(coin.ticker) + ' • $' + fmtPrice(coin.price)
        +         ' <span class="' + (coin.change >= 0 ? 'pos' : 'neg') + '">'
        +           (coin.change >= 0 ? '+' : '') + coin.change.toFixed(2) + '%</span>'
        +       '</div>'
        +     '</div>'
        +   '</div>'
        + '</div>';
      return header + paymentMethodGrid() + amountCard(coin);
    }

    return coinListCard();
  }

  function mount() {
    /* ------- coin picker ------- */
    Utils.qsa('[data-buy-ticker]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.setViewState('buyCoin', btn.dataset.buyTicker);
        App.setViewState('buyAmount', '');
        App.setViewState('buyPayMethod', null);
        Router.go('buy-payment', { step: 'payment' });
      });
    });

    /* ------- payment method picker ------- */
    Utils.qsa('[data-pay-method]').forEach(function (card) {
      card.addEventListener('click', function () {
        App.setViewState('buyPayMethod', card.dataset.payMethod);
        Router.replace('buy-payment', { step: 'payment' });
      });
    });

    /* ------- amount input (debounced re-render for live preview) ------- */
    var amountInput = document.getElementById('buyUsdInput');
    if (amountInput) {
      var debounced = Utils.debounce(function (e) {
        App.setViewState('buyAmount', e.target.value);
        Router.replace('buy-payment', { step: 'payment' });
        /* Restore focus after re-render */
        setTimeout(function () {
          var el = document.getElementById('buyUsdInput');
          if (el) {
            el.focus();
            try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {}
          }
        }, 10);
      }, 400);
      amountInput.addEventListener('input', debounced);
    }

    /* ------- quick amount buttons ------- */
    Utils.qsa('[data-quick]').forEach(function (el) {
      el.addEventListener('click', function () {
        App.setViewState('buyAmount', el.dataset.quick);
        Router.replace('buy-payment', { step: 'payment' });
      });
    });

    /* ------- confirm ------- */
    var confirmBtn = document.getElementById('confirmBuyBtn');
    if (confirmBtn) confirmBtn.addEventListener('click', confirmPurchase);

    /* ------- back ------- */
    Utils.qsa('[data-back-btn]').forEach(function (btn) {
      btn.addEventListener('click', function () { Router.back('buy'); });
    });
    var backToCoins = document.getElementById('backToCoinsBtn');
    if (backToCoins) {
      backToCoins.addEventListener('click', function () {
        App.setViewState('buyCoin', null);
        App.setViewState('buyAmount', '');
        App.setViewState('buyPayMethod', null);
        Router.replace('buy');
      });
    }
  }

  function unmount() { /* no subscriptions */ }

  /* ---------------- confirm flow ---------------- */

  function confirmPurchase() {
    var user = App.getCurrentUser();
    if (!user) return;

    var coin = currentCoin();
    if (!coin) { Toast.error('Select a coin first'); return; }

    var pay = currentPay();
    if (!pay) { Toast.error('Please select a payment method'); return; }

    var amt = currentAmount();
    if (amt < 10) { Toast.error('Minimum purchase is $10'); return; }

    var qty = amt / coin.price;

    /* Mock: treat as an instant fiat-on-ramp (no wallet debit).
       In production, the payment processor would confirm the charge,
       then a webhook would call an equivalent of this block. */
    DB.wallets.credit(user.id, 'spot', coin.ticker, qty,
      'Bought ' + qty.toFixed(6) + ' ' + coin.ticker + ' via ' + pay.name,
      'deposit');

    /* Add to holdings list (used by Dashboard portfolio calc). */
    var holdings = (user.investments || []).slice();
    holdings.push({
      coin: coin.ticker,
      amount: qty,
      buyPrice: coin.price,
      date: new Date().toISOString().slice(0, 10)
    });
    DB.users.update(user.id, { investments: holdings });

    /* Notification */
    DB.notifications.push(user.id, {
      type: 'deposit',
      title: 'Purchase Complete',
      desc: 'You bought ' + qty.toFixed(6) + ' ' + coin.ticker + ' for ' + fmtUSD(amt) + ' via ' + pay.name + '.'
    });

    Toast.success('Purchase successful! ' + qty.toFixed(4) + ' ' + coin.ticker + ' added');
    App.setViewState('buyCoin', null);
    App.setViewState('buyAmount', '');
    App.setViewState('buyPayMethod', null);
    Router.replace('buy');
  }

  V.buy = { render: render, mount: mount, unmount: unmount };

})(); 