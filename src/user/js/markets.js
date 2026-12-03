/* ============================================================
   USER VIEW — MARKETS
   ------------------------------------------------------------
   14-coin market list with:
   - Tabs (spot / futures / margin / p2p / earn)
   - Search by ticker or name
   - Sort: Market Cap / Top Gainers / Top Losers / Top Volume
   - Filter: All / Layer 1 / Layer 2 / DeFi / Meme / Stablecoin
   - Star watchlist toggle (persisted per-user via DB.users.update)
   - Live prices refreshed every 2.5s by price-simulation.js

   Live-update channels subscribed on mount:
   - '*' — not subscribed (would fire on every event, wasteful)
   Instead, price-simulation.js writes into App.viewState.prices
   and calls a global refresh hook (see mount()). The hook is
   unregistered on unmount.
   ============================================================ */

(function () {
  'use strict';

  var V = window.Views = window.Views || {};
  var refreshInterval = null;
  var unsubs = [];

  /* ---------------- helpers ---------------- */

  function currentUser() { return App.getCurrentUser(); }

  function getPrices() {
    var sim = App.getViewState('prices');
    return (Array.isArray(sim) && sim.length) ? sim : window.COINS;
  }

  function filterAndSort() {
    var sortBy   = App.getViewState('marketSort') || 'Market Cap';
    var category = App.getViewState('marketCategory') || 'All';
    var search   = (App.getViewState('marketSearch') || '').toLowerCase();
    var tab      = App.getViewState('marketTab') || 'spot';
    var prices   = getPrices();

    var filtered = prices.slice();

    /* Only 'spot' shows live data in mock — the other tabs are visual only. */
    if (tab !== 'spot') {
      return [];   /* empty list — the view shows a placeholder */
    }

    if (search) {
      filtered = filtered.filter(function (c) {
        return (c.ticker || '').toLowerCase().indexOf(search) >= 0
          || (c.name || '').toLowerCase().indexOf(search) >= 0;
      });
    }

    if (category && category !== 'All') {
      filtered = filtered.filter(function (c) { return c.cat === category; });
    }

    if (sortBy === 'Top Gainers') {
      filtered.sort(function (a, b) { return b.change - a.change; });
    } else if (sortBy === 'Top Losers') {
      filtered.sort(function (a, b) { return a.change - b.change; });
    } else if (sortBy === 'Top Volume') {
      filtered.sort(function (a, b) {
        return parseFloat(b.vol) - parseFloat(a.vol);
      });
    } else if (sortBy === 'New Listings') {
      /* Mock: no listing dates — treat as Market Cap order. */
    }
    return filtered;
  }

  /* ---------------- partials ---------------- */

  function tabsRow() {
    var tabs = ['spot', 'futures', 'margin', 'p2p', 'earn'];
    var current = App.getViewState('marketTab') || 'spot';
    return ''
      + '<div class="tabs">'
      +   tabs.map(function (t) {
          return '<div class="tab ' + (current === t ? 'active' : '') + '" data-mkt-tab="' + t + '">'
            + capFirst(t) + '</div>';
        }).join('')
      + '</div>';
  }

  function filterBar() {
    var sortBy   = App.getViewState('marketSort') || 'Market Cap';
    var category = App.getViewState('marketCategory') || 'All';
    var search   = App.getViewState('marketSearch') || '';

    var sortOptions = ['Market Cap', 'Top Gainers', 'Top Losers', 'Top Volume', 'New Listings'];
    var catOptions = ['All', 'Layer 1', 'Layer 2', 'DeFi', 'Meme', 'Stablecoin'];

    return ''
      + '<div class="filter-bar" style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">'
      +   '<input type="text" id="mktSearch" placeholder="Search markets..." '
      +     'value="' + esc(search) + '" '
      +     'style="flex:1;min-width:180px;padding:10px 14px;background:var(--platinum-light);'
      +     'border:1px solid var(--gm);border-radius:10px;font-size:12px">'
      +   '<select id="mktSort" style="padding:10px 14px;background:var(--platinum-light);'
      +     'border:1px solid var(--gm);border-radius:10px;font-size:12px;font-weight:600">'
      +     sortOptions.map(function (o) {
            return '<option ' + (o === sortBy ? 'selected' : '') + '>' + esc(o) + '</option>';
          }).join('')
      +   '</select>'
      +   '<select id="mktCategory" style="padding:10px 14px;background:var(--platinum-light);'
      +     'border:1px solid var(--gm);border-radius:10px;font-size:12px;font-weight:600">'
      +     catOptions.map(function (o) {
            return '<option ' + (o === category ? 'selected' : '') + '>' + esc(o) + '</option>';
          }).join('')
      +   '</select>'
      + '</div>';
  }

  function tableRows() {
    var prices = filterAndSort();
    if (prices.length === 0) {
      var tab = App.getViewState('marketTab') || 'spot';
      return ''
        + '<tr><td colspan="5"><div class="empty">'
        +   '<i class="fas fa-chart-line"></i>'
        +   '<p>' + (tab === 'spot' ? 'No markets match your filters' : capFirst(tab) + ' is not available in this demo') + '</p>'
        + '</div></td></tr>';
    }

    var user = currentUser();
    var watchlist = (user && user.watchlist) || [];

    return prices.map(function (c) {
      var isWatched = watchlist.indexOf(c.ticker) >= 0;
      var changeClass = c.change >= 0 ? 'pos' : 'neg';
      var changeIcon = c.change >= 0 ? 'fa-arrow-up' : 'fa-arrow-down';
      return ''
        + '<tr data-mkt-row="' + esc(c.ticker) + '">'
        +   '<td>'
        +     '<div class="mkt-asset">'
        +       '<div class="mkt-icon" style="background:' + esc(c.color) + '">' + esc(c.ticker.charAt(0)) + '</div>'
        +       '<div>'
        +         '<div class="mkt-name">' + esc(c.name)
        +           '<span style="font-size:9px;padding:1px 5px;background:var(--platinum-light);'
        +           'color:var(--ts);border-radius:4px;font-weight:700;margin-left:4px">' + esc(c.lev) + '</span>'
        +         '</div>'
        +         '<div class="mkt-sym">' + esc(c.ticker) + '/USDT</div>'
        +       '</div>'
        +     '</div>'
        +   '</td>'
        +   '<td data-price-ticker="' + esc(c.ticker) + '">$' + fmtPrice(c.price) + '</td>'
        +   '<td class="' + changeClass + '" data-change-ticker="' + esc(c.ticker) + '">'
        +     '<i class="fas ' + changeIcon + '"></i> ' + Math.abs(c.change).toFixed(2) + '%'
        +   '</td>'
        +   '<td>' + esc(c.vol) + ' USDT</td>'
        +   '<td>'
        +     '<i class="fas fa-star star ' + (isWatched ? 'active' : '') + '" '
        +       'data-mkt-watch="' + esc(c.ticker) + '" style="cursor:pointer"></i>'
        +   '</td>'
        + '</tr>';
    }).join('');
  }

  function table() {
    return ''
      + '<div class="tbl-wrap">'
      +   '<table class="tbl">'
      +     '<thead><tr>'
      +       '<th>Market</th><th>Price</th><th>24h Change</th><th>24h Volume</th><th></th>'
      +     '</tr></thead>'
      +     '<tbody id="mktBody">' + tableRows() + '</tbody>'
      +   '</table>'
      + '</div>';
  }

  function capFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  /* ---------------- view module ---------------- */

  function render() {
    return tabsRow() + filterBar() + table();
  }

  function mount() {
    /* ------- tab clicks ------- */
    Utils.qsa('[data-mkt-tab]').forEach(function (el) {
      el.addEventListener('click', function () {
        App.setViewState('marketTab', el.dataset.mktTab);
        Router.replace('markets');
      });
    });

    /* ------- search ------- */
    var search = document.getElementById('mktSearch');
    if (search) {
      var debounced = Utils.debounce(function (e) {
        App.setViewState('marketSearch', e.target.value);
        refreshBody();
      }, 200);
      search.addEventListener('input', debounced);
    }

    /* ------- sort ------- */
    var sortSel = document.getElementById('mktSort');
    if (sortSel) {
      sortSel.addEventListener('change', function (e) {
        App.setViewState('marketSort', e.target.value);
        refreshBody();
      });
    }

    /* ------- category ------- */
    var catSel = document.getElementById('mktCategory');
    if (catSel) {
      catSel.addEventListener('change', function (e) {
        App.setViewState('marketCategory', e.target.value);
        refreshBody();
      });
    }

    /* ------- watch toggles + row navigation ------- */
    bindRowHandlers();

    /* ------- live price refresh ------- */
    refreshInterval = setInterval(refreshBody, 2500);
  }

  function unmount() {
    if (refreshInterval) {
      clearInterval(refreshInterval);
      refreshInterval = null;
    }
    unsubs.forEach(function (u) { try { u(); } catch (e) {} });
    unsubs = [];
  }

  /* ---------------- internals ---------------- */

  function refreshBody() {
    var body = document.getElementById('mktBody');
    if (!body) return;
    body.innerHTML = tableRows();
    bindRowHandlers();
  }

  function bindRowHandlers() {
    Utils.qsa('[data-mkt-watch]').forEach(function (star) {
      /* Guard against double-binding when refreshBody runs repeatedly. */
      if (star.dataset.bound === '1') return;
      star.dataset.bound = '1';
      star.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleWatch(star.dataset.mktWatch);
      });
    });

    Utils.qsa('[data-mkt-row]').forEach(function (row) {
      if (row.dataset.bound === '1') return;
      row.dataset.bound = '1';
      row.addEventListener('click', function () {
        App.setViewState('tradePair', row.dataset.mktRow + '/USDT');
        App.go('trade');
      });
    });
  }

  function toggleWatch(ticker) {
    var u = currentUser();
    if (!u) return;
    var list = (u.watchlist || []).slice();
    var i = list.indexOf(ticker);
    if (i >= 0) { list.splice(i, 1); Toast.info('Removed from watchlist'); }
    else { list.push(ticker); Toast.success('Added to watchlist'); }
    DB.users.update(u.id, { watchlist: list });
    refreshBody();
  }

  V.markets = { render: render, mount: mount, unmount: unmount };

})();