/* ============================================================
   MODELS — canonical shapes + pure math on domain objects
   ------------------------------------------------------------
   normalizeUser is the SINGLE source of truth for what a User
   object looks like. Every DB read and write passes through it,
   so views can assume the normalized shape.

   Pure functions only — no Store, no DB, no side effects.
   ============================================================ */

(function () {
  'use strict';

  var WALLET_NAMES = window.WALLET_NAMES || ['spot', 'funding', 'futures', 'earn', 'margin'];
  var COINS_BY_TICKER = window.COINS_BY_TICKER || {};

  /* ---------------- helpers ---------------- */

  function arr(x) { return Array.isArray(x) ? x : []; }
  function num(x, fb) { var n = typeof x === 'number' ? x : parseFloat(x); return isFinite(n) ? n : (fb == null ? 0 : fb); }
  function str(x, fb) { return (typeof x === 'string' && x.length > 0) ? x : (fb == null ? '' : fb); }
  function bool(x) { return x === true; }

  function generateReferralCode(name) {
    var first = String(name || 'USER').split(' ')[0].toUpperCase().replace(/[^A-Z]/g, '');
    if (!first) first = 'USER';
    var suffix = Math.floor(1000 + Math.random() * 9000);
    return 'ITFX-' + first + '-' + suffix;
  }

  /* ---------------- normalizers ---------------- */

  /**
   * Return a NEW user object with every field guaranteed to exist and
   * be the right type. Never mutates the input.
   * @param {object} u
   * @returns {object}
   */
  function normalizeUser(u) {
    if (!u || typeof u !== 'object') u = {};

    var out = {
      id: str(u.id, newId('usr')),
      name: str(u.name, 'Anonymous'),
      email: str(u.email).toLowerCase(),
      phone: str(u.phone),
      password: str(u.password),                          // MOCK ONLY. Supabase Auth replaces this.
      federalCode: str(u.federalCode, 'ITFX-0000-XX'),
      joinDate: str(u.joinDate, new Date().toISOString().slice(0, 10)),
      kycStatus: ['Unverified', 'Pending', 'Verified', 'Rejected'].indexOf(u.kycStatus) >= 0 ? u.kycStatus : 'Unverified',
      status: ['Active', 'Suspended', 'Frozen', 'Banned'].indexOf(u.status) >= 0 ? u.status : 'Active',
      twoFactorEnabled: bool(u.twoFactorEnabled),
      antiPhishingCode: str(u.antiPhishingCode),
      country: str(u.country, 'United States'),
      balanceVisible: u.balanceVisible !== false,
      referralCode: str(u.referralCode, generateReferralCode(u.name)),
      referralCommission: num(u.referralCommission, 0),
      referredBy: u.referredBy == null ? null : String(u.referredBy),
      firstInvestmentMade: bool(u.firstInvestmentMade),
      totalEarned: num(u.totalEarned, 0),
      forcePasswordChange: bool(u.forcePasswordChange)
    };

    /* wallets — always an object with all 5 wallets present (each an object of ticker→qty) */
    out.wallets = {};
    for (var i = 0; i < WALLET_NAMES.length; i++) {
      var wname = WALLET_NAMES[i];
      var src = (u.wallets && u.wallets[wname]) || {};
      var dst = {};
      Object.keys(src).forEach(function (ticker) {
        var v = num(src[ticker], 0);
        if (v !== 0) dst[ticker] = v;
      });
      out.wallets[wname] = dst;
    }

    /* investments — normalize the simple holdings list */
    out.investments = arr(u.investments).map(function (inv) {
      return {
        coin: str(inv.coin, 'BTC'),
        amount: num(inv.amount, 0),
        buyPrice: num(inv.buyPrice, 0),
        date: str(inv.date, new Date().toISOString().slice(0, 10))
      };
    }).filter(function (inv) { return inv.amount > 0; });

    /* transactions */
    out.transactions = arr(u.transactions).map(function (t) {
      return {
        id: str(t.id, newId('tx')),
        type: str(t.type, 'unknown'),
        asset: str(t.asset, 'USDT'),
        amount: num(t.amount, 0),
        value: num(t.value, 0),
        status: str(t.status, 'Completed'),
        date: str(t.date, new Date().toLocaleString('en-US')),
        note: str(t.note)
      };
    });

    /* devices */
    out.devices = arr(u.devices).map(function (d) {
      return {
        id: d.id != null ? d.id : Date.now() + Math.random(),
        name: str(d.name, 'Unknown device'),
        ip: str(d.ip),
        location: str(d.location),
        last: str(d.last)
      };
    });

    /* loginHistory */
    out.loginHistory = arr(u.loginHistory).map(function (l) {
      return {
        date: str(l.date),
        ip: str(l.ip),
        loc: str(l.loc),
        device: str(l.device),
        status: str(l.status, 'Success')
      };
    });

    /* bankAccounts */
    out.bankAccounts = arr(u.bankAccounts).map(function (b) {
      return {
        id: b.id != null ? b.id : Date.now() + Math.random(),
        bank: str(b.bank, 'Bank'),
        last4: str(b.last4, '0000').slice(-4),
        holder: str(b.holder)
      };
    });

    /* creditCards */
    out.creditCards = arr(u.creditCards).map(function (c) {
      return {
        id: c.id != null ? c.id : Date.now() + Math.random(),
        brand: str(c.brand, 'Card'),
        last4: str(c.last4, '0000').slice(-4),
        exp: str(c.exp, '12/30')
      };
    });

    /* withdrawalWhitelist */
    out.withdrawalWhitelist = arr(u.withdrawalWhitelist).map(function (w) {
      return {
        id: w.id != null ? w.id : Date.now() + Math.random(),
        label: str(w.label),
        address: str(w.address)
      };
    });

    /* notifications */
    out.notifications = arr(u.notifications).map(function (n) {
      return {
        id: n.id != null ? n.id : Date.now() + Math.random(),
        type: str(n.type, 'info'),
        title: str(n.title, 'Notification'),
        desc: str(n.desc),
        time: str(n.time, 'Just now'),
        read: bool(n.read)
      };
    });

    /* adminNotes */
    out.adminNotes = arr(u.adminNotes).map(function (n) {
      return {
        admin: str(n.admin, 'System'),
        text: str(n.text),
        date: str(n.date, new Date().toLocaleString('en-US'))
      };
    });

    /* referrals — entries this user has made (this user is the referrer) */
    out.referrals = arr(u.referrals).map(function (r) {
      return {
        userId: str(r.userId),
        name: str(r.name),
        email: str(r.email),
        joined: str(r.joined),
        firstInvestment: num(r.firstInvestment, 0),
        commissionEarned: num(r.commissionEarned, 0),
        status: str(r.status, 'Pending'),   // "Pending" | "Completed" | "Deleted"
        completedAt: str(r.completedAt)
      };
    });

    return out;
  }

  /**
   * Canonical default user — used only by seed.js. Do NOT call from views.
   */
  function defaultUser() {
    return normalizeUser({
      id: newId('usr'),
      name: 'Adam Harris',
      email: 'demo@investr-tfxcrypto.com',
      phone: '+1 (555) 123-4567',
      password: window.DEMO_USER_PASSWORD || 'Password123',
      federalCode: 'ITFX-8839-XA',
      joinDate: '2025-01-15',
      kycStatus: 'Verified',
      twoFactorEnabled: false,
      antiPhishingCode: '',
      country: 'United States',
      balanceVisible: true,
      referralCode: generateReferralCode('Adam'),
      referralCommission: 150,
      referredBy: null,
      firstInvestmentMade: true,
      totalEarned: 45200,
      wallets: {
        spot:    { BTC: 0.85, ETH: 12.5, USDT: 25400, SOL: 120, BNB: 8, XRP: 5000, ADA: 10000, DOGE: 50000, SHIB: 5000000, PEPE: 10000000 },
        funding: { USDT: 1200, BTC: 0.05 },
        futures: { USDT: 8500 },
        earn:    { USDT: 15000, ETH: 5, SOL: 40 },
        margin:  { USDT: 3200 }
      },
      investments: [
        { coin: 'BTC', amount: 0.15, buyPrice: 28000, date: '2025-06-10' },
        { coin: 'ETH', amount: 3,    buyPrice: 1500,  date: '2025-08-22' },
        { coin: 'SOL', amount: 50,   buyPrice: 20,    date: '2025-09-15' }
      ],
      transactions: [
        { id: 't1', type: 'deposit',    asset: 'BTC', amount:  0.5,  value:  17700, status: 'Completed', date: '2026-11-07 08:30' },
        { id: 't2', type: 'order',      asset: 'BTC/USDT', amount: -0.1, value: -3540, status: 'Filled', date: '2026-11-06 15:22' },
        { id: 't3', type: 'deposit',    asset: 'USDT', amount: 5000, value:  5000,  status: 'Completed', date: '2026-11-05 12:00' },
        { id: 't4', type: 'withdrawal', asset: 'ETH', amount: -2,    value: -3956,  status: 'Completed', date: '2026-11-04 09:15' }
      ],
      devices: [
        { id: 1, name: 'iPhone 15 Pro', ip: '192.168.1.42', location: 'New York, US', last: 'Today 8:41 AM' },
        { id: 2, name: 'MacBook Pro',   ip: '192.168.1.43', location: 'New York, US', last: 'Yesterday' }
      ],
      loginHistory: [
        { date: '2026-11-07 08:41', ip: '192.168.1.42', loc: 'New York, US', device: 'Chrome/Windows', status: 'Success' }
      ],
      bankAccounts: [{ id: 1, bank: 'Chase Bank', last4: '4321', holder: 'Adam Harris' }],
      creditCards:  [{ id: 1, brand: 'Visa',       last4: '8765', exp: '12/28' }],
      withdrawalWhitelist: [],
      notifications: [
        { id: 1, type: 'deposit', title: 'Deposit Confirmed',    desc: '0.5 BTC deposited successfully',                          time: '2m ago', read: false },
        { id: 2, type: 'login',   title: 'New Login Detected',   desc: 'Chrome on Windows from New York, US',                     time: '1h ago', read: false },
        { id: 3, type: 'order',   title: 'Order Filled',         desc: 'Buy 0.1 BTC at $35,400 filled',                           time: '3h ago', read: true  }
      ],
      adminNotes: [],
      referrals: [
        { userId: 'usr_demo_referral_1', name: 'Alex Morgan', email: 'alex@email.com', joined: '2026-07-10',
          firstInvestment: 3000, commissionEarned: 300, status: 'Completed', completedAt: '2026-07-15 09:00' }
      ]
    });
  }

  /**
   * Normalize an investment schedule (returned by DB.investments.*).
   */
  function normalizeSchedule(s) {
    if (!s || typeof s !== 'object') return null;
    var days = arr(s.days).map(function (d) {
      return {
        dayNumber: num(d.dayNumber, 0),
        amount: num(d.amount, 0),
        payoutTimestamp: num(d.payoutTimestamp, 0),
        dateLabel: str(d.dateLabel),
        paid: bool(d.paid),
        paidAt: d.paidAt == null ? null : str(d.paidAt)
      };
    });
    return {
      id: str(s.id, newId('inv')),
      userId: str(s.userId),
      planId: str(s.planId, 'starter'),
      planName: str(s.planName, 'Starter'),
      principal: num(s.principal, 0),
      roi: num(s.roi, 0),
      totalReturn: num(s.totalReturn, 0),
      dailyAmount: num(s.dailyAmount, 0),
      startDate: str(s.startDate, new Date().toLocaleString('en-US')),
      startTimestamp: num(s.startTimestamp, Date.now()),
      status: ['active', 'completed'].indexOf(s.status) >= 0 ? s.status : 'active',
      days: days,
      completedAt: s.completedAt == null ? null : str(s.completedAt)
    };
  }

  /**
   * Normalize a raw transaction (used by DB.transactions.* if a view
   * ever calls with an un-normalized object).
   */
  function normalizeTransaction(t) {
    if (!t || typeof t !== 'object') return null;
    return {
      id: str(t.id, newId('tx')),
      type: str(t.type, 'unknown'),
      asset: str(t.asset, 'USDT'),
      amount: num(t.amount, 0),
      value: num(t.value, 0),
      status: str(t.status, 'Completed'),
      date: str(t.date, new Date().toLocaleString('en-US')),
      note: str(t.note)
    };
  }

  /* ---------------- wallet math ---------------- */

  /**
   * USD value of one wallet for a user.
   * @param {object} user — normalized user
   * @param {string} walletName — 'spot' | 'funding' | ...
   * @param {object} [coinPriceMap] — optional ticker→price override; else uses window.COINS_BY_TICKER
   * @returns {number}
   */
  function calcWalletUSD(user, walletName, coinPriceMap) {
    if (!user || !user.wallets || !user.wallets[walletName]) return 0;
    var holdings = user.wallets[walletName];
    var total = 0;
    Object.keys(holdings).forEach(function (ticker) {
      var qty = num(holdings[ticker], 0);
      if (qty === 0) return;
      var price = 0;
      if (coinPriceMap && coinPriceMap[ticker] != null) {
        price = num(coinPriceMap[ticker], 0);
      } else if (COINS_BY_TICKER[ticker]) {
        price = num(COINS_BY_TICKER[ticker].price, 0);
      } else if (ticker === 'USDT') {
        price = 1;
      }
      total += qty * price;
    });
    return total;
  }

  /**
   * USD value of all 5 wallets combined.
   */
  function getTotalBalance(user, coinPriceMap) {
    var sum = 0;
    for (var i = 0; i < WALLET_NAMES.length; i++) {
      sum += calcWalletUSD(user, WALLET_NAMES[i], coinPriceMap);
    }
    return sum;
  }

  /**
   * Total qty of `ticker` across all wallets.
   */
  function getTotalTicker(user, ticker) {
    if (!user || !user.wallets) return 0;
    var sum = 0;
    for (var i = 0; i < WALLET_NAMES.length; i++) {
      var w = user.wallets[WALLET_NAMES[i]] || {};
      sum += num(w[ticker], 0);
    }
    return sum;
  }

  /**
   * Current investment value & PnL for a user (from user.investments[]).
   * Note: this is the "holdings" track record, not the active investment schedules.
   * @returns {{ current:number, invested:number, pnl:number, pct:number }}
   */
  function computeInvestments(user, coinPriceMap) {
    var inv = arr(user && user.investments);
    var current = 0, invested = 0;
    inv.forEach(function (i) {
      var price = coinPriceMap && coinPriceMap[i.coin] != null
        ? num(coinPriceMap[i.coin], 0)
        : (COINS_BY_TICKER[i.coin] ? num(COINS_BY_TICKER[i.coin].price, 0) : num(i.buyPrice, 0));
      current  += num(i.amount, 0) * price;
      invested += num(i.amount, 0) * num(i.buyPrice, 0);
    });
    var pnl = current - invested;
    var pct = invested > 0 ? (pnl / invested) * 100 : 0;
    return { current: current, invested: invested, pnl: pnl, pct: pct };
  }

  /* ---------------- admin model helpers ---------------- */

  function normalizeAdmin(a) {
    if (!a || typeof a !== 'object') return null;
    return {
      id: str(a.id, newId('adm')),
      name: str(a.name, 'Admin'),
      email: str(a.email).toLowerCase(),
      password: str(a.password),
      role: ['Super Admin', 'Finance', 'Support Agent'].indexOf(a.role) >= 0 ? a.role : 'Support Agent',
      twoFactor: bool(a.twoFactor),
      active: a.active !== false,
      createdAt: str(a.createdAt, new Date().toISOString().slice(0, 10))
    };
  }

  /* ---------------- export ---------------- */

  window.Models = Object.freeze({
    normalizeUser: normalizeUser,
    defaultUser: defaultUser,
    normalizeSchedule: normalizeSchedule,
    normalizeTransaction: normalizeTransaction,
    normalizeAdmin: normalizeAdmin,
    calcWalletUSD: calcWalletUSD,
    getTotalBalance: getTotalBalance,
    getTotalTicker: getTotalTicker,
    computeInvestments: computeInvestments,
    generateReferralCode: generateReferralCode
  });

  /* Convenience globals */
  window.normalizeUser      = normalizeUser;
  window.calcWalletUSD      = calcWalletUSD;
  window.getTotalBalance    = getTotalBalance;
  window.computeInvestments = computeInvestments;

})();