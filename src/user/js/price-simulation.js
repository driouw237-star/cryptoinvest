/* ============================================================
   PRICE SIMULATION ENGINE
   ------------------------------------------------------------
   Every 2.5s, mutates every coin's price by ±0.2% and change
   by ±0.15 percentage points. Writes the result into
   App.viewState.prices so views (markets, trade, dashboard,
   wallet) can read live prices without owning state.

   Design:
   - Single global interval, started once on app boot.
   - Uses App.getViewState('prices') as the "current price table".
     On boot, that's an empty array — we seed it from COINS.
   - Reads/writes only through App.setViewState so the source of
     truth is centralized.
   - Does NOT emit realtime events. Views poll the viewState or
     re-render on their own timers. This is intentional — emitting
     on every tick would flood subscribers.

   In production, this is replaced by a WebSocket price feed
   (Binance / CoinGecko / Chainlink). The interface is identical:
   `App.setViewState('prices', updatedArray)`.
   ============================================================ */

(function () {
  'use strict';

  var TICK_MS = 2500;
  var VOLATILITY = 0.002;    /* 0.2% max per tick */
  var interval = null;
  var started = false;

  /* Initial price table — seeded from constants.COINS on first tick. */
  function seedPrices() {
    var current = App.getViewState('prices');
    if (Array.isArray(current) && current.length > 0) return current;

    var seeded = (window.COINS || []).map(function (c) {
      return {
        ticker: c.ticker,
        name: c.name,
        color: c.color,
        price: Number(c.price) || 1,
        change: Number(c.change) || 0,
        vol: c.vol || '0M',
        lev: c.lev || '1x',
        cat: c.cat || ''
      };
    });
    App.setViewState('prices', seeded);
    return seeded;
  }

  function tick() {
    var current = App.getViewState('prices');
    if (!Array.isArray(current) || current.length === 0) {
      current = seedPrices();
    }

    var next = current.map(function (c) {
      var delta = (Math.random() - 0.5) * c.price * VOLATILITY;
      var newPrice = Math.max(0.0000001, c.price + delta);
      var newChange = c.change + (Math.random() - 0.5) * 0.15;

      /* Clamp change to a plausible ±25% range. */
      if (newChange > 25) newChange = 25;
      if (newChange < -25) newChange = -25;

      return {
        ticker: c.ticker,
        name: c.name,
        color: c.color,
        price: newPrice,
        change: newChange,
        vol: c.vol,
        lev: c.lev,
        cat: c.cat
      };
    });

    App.setViewState('prices', next);
  }

  function start() {
    if (started) return;
    started = true;
    seedPrices();
    interval = setInterval(tick, TICK_MS);
    /* Run one tick immediately so prices are "live" from the start. */
    tick();
  }

  function stop() {
    if (interval) {
      clearInterval(interval);
      interval = null;
    }
    started = false;
  }

  /** Force a manual price read (used by views that need current prices). */
  function getPrices() {
    var p = App.getViewState('prices');
    if (Array.isArray(p) && p.length > 0) return p;
    return seedPrices();
  }

  /** Look up one coin's current price (or null if unknown). */
  function getPrice(ticker) {
    var prices = getPrices();
    for (var i = 0; i < prices.length; i++) {
      if (prices[i].ticker === ticker) return prices[i].price;
    }
    return null;
  }

  window.PriceSim = Object.freeze({
    start: start,
    stop: stop,
    getPrices: getPrices,
    getPrice: getPrice,
    isRunning: function () { return started; }
  });

})();