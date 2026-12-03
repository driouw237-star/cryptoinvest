/* ============================================================
   USER VIEW — INVEST
   ------------------------------------------------------------
   Three views in one module:
   1. Plan picker (default):
      - 3 plan cards (Starter / Growth / Premium) with ROI badge
      - Active investments list (with progress bars)
      - Investment history list
      - Footer invest banner

   2. Plan detail (invest-plan route with viewState.investPlan set):
      - Amount input with live ROI estimate
      - Quick amounts (min / midpoint / max)
      - Daily payout preview
      - Confirm → debits spot USDT, creates schedule, fires
        referral commission (if this is user's first investment)

   3. Live progress:
      - After investment, active schedule card shows Day 1..N
        with paid/pending state — updated by payout-engine.js
        which credits each day when its payoutTimestamp passes.
   ============================================================ */

(function () {
  'use strict';

  var V = window.Views = window.Views || {};
  var unsubs = [];
  var refreshInterval = null;

  /* ---------------- helpers ---------------- */

  function user() { return App.getCurrentUser(); }

  function planFromId(id) {
    var plans = window.INVESTMENT_PLANS || {};
    return plans[id] || plans.starter;
  }

  function currentPlan() {
    var id = App.getViewState('investPlan');
    return id ? planFromId(id) : null;
  }

  function schedules(userId) {
    return DB.investments.listByUser(userId);
  }

  function capFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  function spotUSDT(user) {
    return user && user.wallets && user.wallets.spot ? (user.wallets.spot.USDT || 0) : 0;
  }

  /* ---------------- step 1: plan picker ---------------- */

  function heroCard(user) {
    var totalUSD = Models.getTotalBalance(user, priceMap());
    var visible = user.balanceVisible !== false;
    return ''
      + '<div class="card" style="background:linear-gradient(135deg,var(--navy),var(--primary));'
      +     'color:#fff;padding:28px;border-radius:var(--card-radius);margin-bottom:24px;'
      +     'box-shadow:0 16px 40px -12px rgba(10,14,42,.4)">'
      +   '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:20px;'
      +       'align-items:center;position:relative;z-index:1">'
      +     '<div>'
      +       '<div style="font-size:11px;font-weight:800;text-transform:uppercase;'
      +           'letter-spacing:1px;color:rgba(255,255,255,.6);margin-bottom:6px">Your Balance</div>'
      +       '<div style="font-size:36px;font-weight:900;letter-spacing:-1px">'
      +         (visible ? fmtUSD(totalUSD) : '****') + '</div>'
      +     '</div>'
      +     '<div style="text-align:right">'
      +       '<div style="font-size:11px;font-weight:800;text-transform:uppercase;'
      +           'letter-spacing:1px;color:rgba(255,255,255,.6);margin-bottom:6px">Estimated Return</div>'
      +       '<div style="font-size:36px;font-weight:900;letter-spacing:-1px;color:var(--gold-light)">'
      +         'Up to 50%</div>'
      +       '<div style="font-size:12px;font-weight:600;color:rgba(255,255,255,.6)">'
      +         'across all plans</div>'
      +     '</div>'
      +   '</div>'
      + '</div>';
  }

  function priceMap() {
    var sim = App.getViewState('prices');
    var list = (Array.isArray(sim) && sim.length) ? sim : window.COINS;
    var m = {};
    list.forEach(function (c) { m[c.ticker] = c.price; });
    return m;
  }

  function plansGrid() {
    var plans = window.INVESTMENT_PLANS || {};
    var ordered = ['starter', 'growth', 'premium'];
    return ''
      + '<div class="card" style="background:transparent;box-shadow:none;border:none;padding:0">'
      +   '<div class="card-header" style="padding:0 4px"><h3>Investment Plans</h3></div>'
      +   '<div class="grid-3" style="margin-bottom:20px">'
      +     ordered.map(function (id) {
            var p = plans[id];
            if (!p) return '';
            var featured = id === 'growth';
            return ''
              + '<div class="plan-card ' + (featured ? 'featured' : '') + '" '
              +     'data-invest-plan="' + esc(id) + '" style="cursor:pointer">'
              +   '<h4>' + esc(p.name) + '</h4>'
              +   '<div class="plan-range">' + esc(p.range) + '</div>'
              +   '<div class="plan-roi-label">Expected ROI</div>'
              +   '<div class="plan-roi">' + p.roi + '%</div>'
              +   '<div class="plan-limits">Min: $' + p.min.toLocaleString()
              +     ' · Max: $' + p.max.toLocaleString()
              +     '<br><span style="color:var(--gold);font-weight:700">'
              +     'Payouts over ' + p.days + ' days</span></div>'
              +   '<button class="btn btn-gold mt-16" type="button" '
              +     'style="padding:12px;font-size:13px" data-invest-plan-btn="' + esc(id) + '">'
              +     'Invest in ' + esc(p.name) + '</button>'
              + '</div>';
          }).join('')
      +   '</div>'
      + '</div>';
  }

  function activeInvestmentsCard(user) {
    var list = schedules(user.id).filter(function (s) { return s.status === 'active'; });
    if (list.length === 0) {
      return ''
        + '<div class="card">'
        +   '<div class="card-header"><h3>Your Active Investments</h3></div>'
        +   '<div class="empty"><i class="fas fa-rocket"></i><p>No active investments yet</p></div>'
        + '</div>';
    }

    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Your Active Investments</h3></div>'
      +   list.map(renderScheduleCard).join('')
      + '</div>';
  }

  function renderScheduleCard(s) {
    var paidDays = s.days.filter(function (d) { return d.paid; }).length;
    var totalDays = s.days.length;
    var progress = totalDays > 0 ? (paidDays / totalDays) * 100 : 0;
    var totalPaid = s.days.filter(function (d) { return d.paid; })
      .reduce(function (a, d) { return a + (d.amount || 0); }, 0);
    var totalRemaining = s.days.filter(function (d) { return !d.paid; })
      .reduce(function (a, d) { return a + (d.amount || 0); }, 0);

    return ''
      + '<div class="schedule-card" style="background:rgba(255,255,255,.75);'
      +     'border:1px solid var(--platinum);border-radius:16px;padding:20px;margin-bottom:16px">'
      +   '<div style="display:flex;justify-content:space-between;align-items:center;'
      +       'margin-bottom:16px;flex-wrap:wrap;gap:8px">'
      +     '<div>'
      +       '<div style="font-size:15px;font-weight:800">'
      +         esc(s.planName) + ' Plan · ' + fmtUSD(s.principal) + '</div>'
      +       '<div style="font-size:11px;color:var(--ts);font-weight:600;margin-top:4px">'
      +         'Started ' + esc(s.startDate) + '</div>'
      +     '</div>'
      +     '<span class="schedule-status active" style="font-size:10px;font-weight:800;'
      +         'padding:4px 10px;border-radius:999px;background:#ECFDF5;color:var(--success)">Active</span>'
      +   '</div>'
      +   '<div style="height:8px;background:var(--gl);border-radius:999px;overflow:hidden;'
      +       'margin-bottom:12px">'
      +     '<div style="height:100%;border-radius:999px;'
      +       'background:linear-gradient(90deg,var(--gold),var(--gold-light));'
      +       'width:' + progress + '%"></div>'
      +   '</div>'
      +   '<div style="display:flex;justify-content:space-between;font-size:11px;'
      +       'color:var(--ts);font-weight:600;margin-bottom:12px;flex-wrap:wrap;gap:8px">'
      +     '<span>' + paidDays + ' of ' + totalDays + ' days paid</span>'
      +     '<span>Paid: ' + fmtUSD(totalPaid) + '</span>'
      +     '<span>Remaining: ' + fmtUSD(totalRemaining) + '</span>'
      +   '</div>'
      +   '<div style="display:flex;flex-direction:column;gap:6px">'
      +     s.days.map(function (d) {
            var paid = d.paid;
            return ''
              + '<div style="display:flex;justify-content:space-between;align-items:center;'
              +   'padding:10px 14px;border-radius:10px;font-size:12px;font-weight:600;'
              +   'background:' + (paid ? '#ECFDF5' : 'var(--platinum-light)')
              +   ';border:1px solid ' + (paid ? '#A7F3D0' : 'var(--gl)') + '">'
              +   '<span style="font-weight:800;color:var(--tp)">'
              +     'Day ' + d.dayNumber + ' · ' + esc(d.dateLabel) + '</span>'
              +   '<span style="font-weight:800;color:' + (paid ? 'var(--success)' : 'var(--ts)') + '">'
              +     (paid ? '+' : '—') + ' ' + fmtUSD(d.amount) + '</span>'
              +   (paid
                  ? '<i class="fas fa-circle-check" style="color:var(--success);font-size:14px"></i>'
                  : '<span style="font-size:10px;color:var(--ts);font-weight:700">PENDING</span>')
              + '</div>';
          }).join('')
      +   '</div>'
      + '</div>';
  }

  function historyCard(user) {
    var list = schedules(user.id).slice().reverse();
    if (list.length === 0) {
      return ''
        + '<div class="card">'
        +   '<div class="card-header"><h3>Investment History</h3></div>'
        +   '<div class="empty"><p>No investment history yet</p></div>'
        + '</div>';
    }

    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Investment History</h3></div>'
      +   list.map(function (s) {
          var paidDays = s.days.filter(function (d) { return d.paid; }).length;
          var totalPaid = s.days.filter(function (d) { return d.paid; })
            .reduce(function (a, d) { return a + (d.amount || 0); }, 0);
          return ''
            + '<div class="schedule-card" style="background:rgba(255,255,255,.75);'
            +     'border:1px solid var(--platinum);border-radius:16px;padding:20px;margin-bottom:16px">'
            +   '<div style="display:flex;justify-content:space-between;align-items:center;'
            +       'margin-bottom:16px;flex-wrap:wrap;gap:8px">'
            +     '<div>'
            +       '<div style="font-size:15px;font-weight:800">'
            +         esc(s.planName) + ' Plan · ' + fmtUSD(s.principal) + '</div>'
            +       '<div style="font-size:11px;color:var(--ts);font-weight:600;margin-top:4px">'
            +         'Started ' + esc(s.startDate) + ' · ROI ' + s.roi + '%</div>'
            +     '</div>'
            +     '<span class="schedule-status ' + (s.status === 'active' ? 'active' : 'completed') + '" '
            +       'style="font-size:10px;font-weight:800;padding:4px 10px;border-radius:999px;'
            +       'background:' + (s.status === 'active' ? '#ECFDF5' : '#EFF6FF') + ';'
            +       'color:' + (s.status === 'active' ? 'var(--success)' : 'var(--primary)') + '">'
            +       capFirst(s.status) + '</span>'
            +   '</div>'
            +   '<div style="display:flex;justify-content:space-between;font-size:11px;'
            +       'color:var(--ts);font-weight:600;flex-wrap:wrap;gap:8px">'
            +     '<span>' + paidDays + ' of ' + s.days.length + ' days paid</span>'
            +     '<span>Total returned: ' + fmtUSD(totalPaid) + '</span>'
            +     '<span>Expected total: ' + fmtUSD(s.totalReturn) + '</span>'
            +   '</div>'
            + '</div>';
        }).join('')
      + '</div>';
  }

  function investFooter() {
    return ''
      + '<div class="footer-invest">'
      +   '<div>'
      +     '<h4><i class="fas fa-chart-line" style="color:var(--gold);margin-right:8px"></i>'
      +       'Invest in cryptocurrency now for a better future</h4>'
      +     '<p>Start building your wealth with as little as $1,000.</p>'
      +     '<div class="limits">'
      +       '<div class="limit-item"><span>Minimum</span><strong>$1,000</strong></div>'
      +       '<div class="limit-item"><span>Maximum</span><strong>$1,000,000</strong></div>'
      +     '</div>'
      +   '</div>'
      +   '<button class="btn-invest" data-invest-plan-btn="starter">'
      +     '<i class="fas fa-arrow-right"></i> Start Investing</button>'
      + '</div>';
  }

  /* ---------------- step 2: plan detail ---------------- */

  function renderPlanDetail(plan) {
    var u = user();
    var visible = u.balanceVisible !== false;
    var totalUSD = Models.getTotalBalance(u, priceMap());
    var midpoint = Math.floor((plan.min + plan.max) / 2);

    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>' + esc(plan.name) + ' Investment Plan</h3></div>'
      +   '<div class="profile-row"><span class="pr-label">Investment Range</span>'
      +     '<span class="pr-value">' + esc(plan.range) + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Expected ROI</span>'
      +     '<span class="pr-value pos" style="font-size:20px;font-weight:900">'
      +       plan.roi + '%</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Payout Period</span>'
      +     '<span class="pr-value">' + plan.days + ' days (daily payouts)</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Minimum</span>'
      +     '<span class="pr-value">$' + plan.min.toLocaleString() + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Maximum</span>'
      +     '<span class="pr-value">$' + plan.max.toLocaleString() + '</span></div>'
      +   '<div class="profile-row"><span class="pr-label">Your Balance</span>'
      +     '<span class="pr-value" style="font-weight:800">'
      +       (visible ? fmtUSD(totalUSD) : '****') + '</span></div>'
      +   '<div class="form-group mt-16">'
      +     '<label>Investment Amount (USD)</label>'
      +     '<input type="number" class="form-control" id="planAmountInput" '
      +       'placeholder="Enter amount" min="' + plan.min + '" max="' + plan.max + '" step="any">'
      +     '<div style="margin-top:8px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px">'
      +       [plan.min, midpoint, plan.max].map(function (v) {
              return '<div data-plan-quick="' + v + '" style="padding:10px;'
                + 'background:var(--platinum-light);border-radius:10px;font-size:12px;'
                + 'font-weight:700;text-align:center;cursor:pointer;border:1px solid var(--gm)">'
                + '$' + v.toLocaleString() + '</div>';
            }).join('')
      +     '</div>'
      +   '</div>'
      +   '<div class="stat-box" style="background:linear-gradient(135deg,rgba(232,176,75,.08),rgba(255,255,255,.5));'
      +       'padding:20px;border-radius:16px;margin-top:16px;border:2px solid var(--gold)">'
      +     '<div class="sb-label" style="color:var(--gold)">Estimated Total Return</div>'
      +     '<div class="sb-value" id="planEstimate" '
      +       'style="font-size:30px;color:var(--primary);font-weight:900">$0.00</div>'
      +     '<div style="font-size:12px;color:var(--ts);font-weight:600">'
      +       'Based on ' + plan.roi + '% ROI over ' + plan.days + ' days</div>'
      +     '<div id="planDailyEstimate" '
      +       'style="font-size:12px;color:var(--success);font-weight:700;margin-top:6px">'
      +       'Daily payout: $0.00</div>'
      +   '</div>'
      +   '<div class="info-box mt-16"><i class="fas fa-circle-info"></i><span>'
      +     'Returns are credited daily to your spot wallet over ' + plan.days + ' days. '
      +     'Minimum $' + plan.min.toLocaleString() + ' · Maximum $' + plan.max.toLocaleString() + '.'
      +   '</span></div>'
      +   '<button class="btn btn-gold mt-16" type="button" id="confirmPlanBtn">'
      +     'Confirm Investment</button>'
      +   '<button class="btn btn-secondary mt-16" type="button" id="backToPlansBtn">'
      +     '<i class="fas fa-arrow-left"></i> Back to Plans</button>'
      + '</div>';
  }

  /* ---------------- view module ---------------- */

  function render() {
    var u = user();
    if (!u) return '';

    var current = Router.current();
    var step = (current.params && current.params.step) || 'picker';

    if (step === 'detail') {
      var plan = currentPlan();
      if (!plan) {
        return '<div class="empty"><p>Select a plan first</p>'
          + '<button class="btn btn-primary mt-16" data-back-btn>Back</button></div>';
      }
      return renderPlanDetail(plan);
    }

    return ''
      + heroCard(u)
      + '<div class="warn-box"><i class="fas fa-triangle-exclamation"></i><span>'
      +   '<strong>Investment Range:</strong> Minimum $1,000 · Maximum $1,000,000 per investment. '
      +   'Returns are credited daily to your spot wallet over 7 days. '
      +   'All investments are subject to market risk.'
      + '</span></div>'
      + plansGrid()
      + activeInvestmentsCard(u)
      + historyCard(u)
      + investFooter();
  }

  function mount() {
    /* ------- plan pickers ------- */
    Utils.qsa('[data-invest-plan-btn], [data-invest-plan]').forEach(function (el) {
      if (el.dataset.bound === '1') return;
      el.dataset.bound = '1';
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        var id = el.dataset.investPlanBtn || el.dataset.investPlan;
        if (!id) return;
        App.setViewState('investPlan', id);
        Router.go('invest-plan', { step: 'detail' });
      });
    });

    /* ------- amount input ------- */
    var amountInput = document.getElementById('planAmountInput');
    if (amountInput) {
      var debounced = Utils.debounce(function () {
        updateEstimate();
      }, 120);
      amountInput.addEventListener('input', debounced);
    }

    /* ------- quick amount buttons ------- */
    Utils.qsa('[data-plan-quick]').forEach(function (el) {
      el.addEventListener('click', function () {
        var v = el.dataset.planQuick;
        var inp = document.getElementById('planAmountInput');
        if (inp) { inp.value = v; updateEstimate(); }
      });
    });

    /* ------- confirm ------- */
    var confirmBtn = document.getElementById('confirmPlanBtn');
    if (confirmBtn) confirmBtn.addEventListener('click', confirmInvestment);

    /* ------- back ------- */
    Utils.qsa('[data-back-btn]').forEach(function (btn) {
      btn.addEventListener('click', function () { Router.back('invest'); });
    });
    var backToPlans = document.getElementById('backToPlansBtn');
    if (backToPlans) {
      backToPlans.addEventListener('click', function () {
        App.setViewState('investPlan', null);
        Router.replace('invest');
      });
    }

    /* ------- live refresh while on plan picker (schedule progress) ------- */
    if (user()) {
      unsubs.push(Realtime.subscribe(CHANNELS.userWallets(user().id), function () {
        /* Re-render only if we're on the plan picker. */
        var cur = Router.current();
        var step = (cur.params && cur.params.step) || 'picker';
        if (step === 'picker') Router.replace('invest');
      }));
    }

    /* Fallback polling for payout engine progress (fires every 5s) */
    refreshInterval = setInterval(function () {
      var cur = Router.current();
      if (cur.view !== 'invest') return;
      var step = (cur.params && cur.params.step) || 'picker';
      if (step === 'picker') Router.replace('invest');
    }, 5000);
  }

  function unmount() {
    unsubs.forEach(function (u) { try { u(); } catch (e) {} });
    unsubs = [];
    if (refreshInterval) {
      clearInterval(refreshInterval);
      refreshInterval = null;
    }
  }

  /* ---------------- internals ---------------- */

  function updateEstimate() {
    var plan = currentPlan();
    if (!plan) return;
    var inp = document.getElementById('planAmountInput');
    var amt = parseFloat(inp && inp.value) || 0;
    var totalReturn = amt * (1 + plan.roi / 100);
    var daily = plan.days > 0 ? totalReturn / plan.days : 0;

    var estEl = document.getElementById('planEstimate');
    var dailyEl = document.getElementById('planDailyEstimate');
    if (estEl) estEl.textContent = fmtUSD(totalReturn);
    if (dailyEl) dailyEl.textContent = 'Daily payout: ' + fmtUSD(daily);
  }

  function confirmInvestment() {
    var u = user();
    if (!u) return;

    var plan = currentPlan();
    if (!plan) { Toast.error('Select a plan first'); return; }

    var inp = document.getElementById('planAmountInput');
    var amount = parseFloat(inp && inp.value);

    if (!amount || amount < plan.min) {
      Toast.error('Minimum investment is $' + plan.min.toLocaleString());
      return;
    }
    if (amount > plan.max) {
      Toast.error('Maximum investment is $' + plan.max.toLocaleString());
      return;
    }

    /* Check spot USDT */
    var have = spotUSDT(u);
    if (amount > have) {
      Toast.error('Insufficient USDT balance. You have ' + fmtUSD(have) + ' in spot.');
      return;
    }

    /* Debit spot USDT (creates a transaction) */
    var debitTx = DB.wallets.debit(u.id, 'spot', 'USDT', amount,
      plan.name + ' plan investment (ROI ' + plan.roi + '% over ' + plan.days + ' days)',
      'invest');
    if (!debitTx) { Toast.error('Investment failed'); return; }

    /* Build schedule */
    var totalReturn = amount * (1 + plan.roi / 100);
    var dailyAmount = totalReturn / plan.days;
    var now = Date.now();
    var oneDayMs = 86400000;

    var days = [];
    for (var i = 0; i < plan.days; i++) {
      var payoutTs = now + (i + 1) * oneDayMs;
      days.push({
        dayNumber: i + 1,
        amount: parseFloat(dailyAmount.toFixed(2)),
        payoutTimestamp: payoutTs,
        dateLabel: Fmt.dateLabel(payoutTs),
        paid: false,
        paidAt: null
      });
    }

    var schedule = {
      planId: plan.id,
      planName: plan.name,
      principal: amount,
      roi: plan.roi,
      totalReturn: parseFloat(totalReturn.toFixed(2)),
      dailyAmount: parseFloat(dailyAmount.toFixed(2)),
      startDate: Fmt.now(),
      startTimestamp: now,
      status: 'active',
      days: days
    };

    var created = DB.investments.create(u.id, schedule);
    if (!created) { Toast.error('Failed to create investment'); return; }

    /* Referral commission (only if first investment + has referrer) */
    if (!u.firstInvestmentMade && u.referredBy) {
      var result = DB.referrals.payFirstInvestmentCommission(u.id, amount);
      if (result.paid) {
        Toast.success('Referral commission of ' + fmtUSD(result.commission) + ' sent to your referrer');
      }
    }

    /* Notification */
    DB.notifications.push(u.id, {
      type: 'invest',
      title: 'Investment Activated',
      desc: plan.name + ' plan of ' + fmtUSD(amount) + ' started. First payout in 24 hours.'
    });

    Toast.success('Investment successful! First payout in 24 hours.');
    App.setViewState('investPlan', null);
    Router.replace('invest');
  }

  V.invest = { render: render, mount: mount, unmount: unmount };

})();