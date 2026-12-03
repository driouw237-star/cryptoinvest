/* ============================================================
   INVESTR-TFCRYPTO — SHARED CONSTANTS
   ------------------------------------------------------------
   Load order: FIRST. Every other file depends on this.
   Exposes on window:
     LS, WALLET_NAMES, COINS, COINS_BY_TICKER,
     DEPOSIT_METHODS, WITHDRAW_METHODS, BUY_PAYMENT_METHODS,
     INVESTMENT_PLANS, DEFAULT_ADMINS, DEFAULT_SETTINGS,
     REFERRAL_COMMISSION_RATE, CHANNELS, DEMO_USER_PASSWORD
   ============================================================ */

(function () {
  'use strict';

  /* ---------------- localStorage keys ---------------- */
  window.LS = Object.freeze({
    USERS:            'itfx_users',
    ADMINS:           'itfx_admin_accounts',
    SESSION:          'itfx_session',
    ADMIN_SESSION:    'itfx_admin_session',
    WATCH:            'itfx_watch',
    STATE:            'itfx_state',
    LOGGED:           'itfx_logged',
    INVEST_SCHEDULES: 'itfx_invest_schedules',
    REFERRAL_LEDGER:  'itfx_referral_ledger',
    PENDING_REFERRAL: 'itfx_pending_referral',
    WITHDRAWAL_QUEUE: 'itfx_withdrawal_queue',
    KYC_QUEUE:        'itfx_kyc_queue',
    BROADCASTS:       'itfx_broadcasts',
    SETTINGS:         'itfx_platform_settings',
    TICKETS:          'itfx_support_tickets',
    CHATS:            'itfx_support_chats',
    APPROVALS:        'itfx_pending_approvals',
    TAGS:             'itfx_user_tags',
    PRESETS:          'itfx_filter_presets',
    COIN_CONFIG:      'itfx_coin_config',
    AUDIT:            'itfx_admin_audit'
  });

  /* ---------------- wallet names ---------------- */
  window.WALLET_NAMES = Object.freeze(['spot', 'funding', 'futures', 'earn', 'margin']);

  /* ---------------- coins (14) ---------------- */
  window.COINS = Object.freeze([
    { ticker:'BTC',   name:'Bitcoin',   color:'#F7931A', price:35403.40,   change:-2.85, vol:'165M',  lev:'5x', cat:'Layer 1' },
    { ticker:'ETH',   name:'Ethereum',  color:'#627EEA', price:1978.08,    change:-3.76, vol:'114M',  lev:'5x', cat:'Layer 1' },
    { ticker:'USDT',  name:'Tether',    color:'#26A17B', price:1.00,       change:0.01,  vol:'152M',  lev:'2x', cat:'Stablecoin' },
    { ticker:'BNB',   name:'BNB',       color:'#F3BA2F', price:312.50,     change:1.24,  vol:'88M',   lev:'3x', cat:'Layer 1' },
    { ticker:'SOL',   name:'Solana',    color:'#9945FF', price:56.21,      change:8.14,  vol:'96.2M', lev:'4x', cat:'Layer 1' },
    { ticker:'XRP',   name:'XRP',       color:'#23292F', price:0.53,       change:0.75,  vol:'42M',   lev:'3x', cat:'Layer 1' },
    { ticker:'ADA',   name:'Cardano',   color:'#0033AD', price:0.38,       change:-1.12, vol:'28M',   lev:'2x', cat:'Layer 1' },
    { ticker:'DOGE',  name:'Dogecoin',  color:'#C2A633', price:0.082,      change:2.41,  vol:'19M',   lev:'5x', cat:'Meme' },
    { ticker:'SHIB',  name:'Shiba Inu', color:'#E84142', price:0.000021,   change:4.12,  vol:'12M',   lev:'5x', cat:'Meme' },
    { ticker:'PEPE',  name:'Pepe',      color:'#3D8130', price:0.0000012,  change:-3.44, vol:'9.8M',  lev:'5x', cat:'Meme' },
    { ticker:'AVAX',  name:'Avalanche', color:'#E84142', price:28.94,      change:-0.87, vol:'14M',   lev:'3x', cat:'Layer 1' },
    { ticker:'LINK',  name:'Chainlink', color:'#2A5ADA', price:14.21,      change:3.12,  vol:'11M',   lev:'4x', cat:'DeFi' },
    { ticker:'UNI',   name:'Uniswap',   color:'#FF007A', price:7.42,       change:-2.34, vol:'8.2M',  lev:'3x', cat:'DeFi' },
    { ticker:'MATIC', name:'Polygon',   color:'#8247E5', price:0.74,       change:1.87,  vol:'7.1M',  lev:'3x', cat:'Layer 2' }
  ]);

  window.COINS_BY_TICKER = Object.freeze(
    window.COINS.reduce(function (acc, c) { acc[c.ticker] = c; return acc; }, {})
  );

  /* ---------------- deposit methods (12) ---------------- */
  window.DEPOSIT_METHODS = Object.freeze([
    { id:'bank',      name:'Bank Transfer',     icon:'fa-university',       color:'#1A1F71', min:50,  fee:'0%',      time:'1-3 days', type:'fiat'   },
    { id:'wire',      name:'Wire Transfer',     icon:'fa-building-columns', color:'#0A0E2A', min:100, fee:'$10',     time:'1-2 days', type:'fiat'   },
    { id:'crypto',    name:'Crypto',            icon:'fa-bitcoin-sign',     color:'#F7931A', min:10,  fee:'Network', time:'Instant',  type:'crypto' },
    { id:'cashapp',   name:'Cash App',          icon:'fa-dollar-sign',      color:'#00D632', min:20,  fee:'1.5%',    time:'Instant',  type:'fiat'   },
    { id:'paypal',    name:'PayPal',            icon:'fa-paypal',           color:'#003087', min:20,  fee:'2.9%',    time:'Instant',  type:'fiat'   },
    { id:'applepay',  name:'Apple Pay',         icon:'fa-apple',            color:'#111111', min:20,  fee:'2.5%',    time:'Instant',  type:'fiat'   },
    { id:'googlepay', name:'Google Pay',        icon:'fa-google',           color:'#4285F4', min:20,  fee:'2.5%',    time:'Instant',  type:'fiat'   },
    { id:'revolut',   name:'Revolut',           icon:'fa-r',                color:'#0666EB', min:20,  fee:'1%',      time:'Instant',  type:'fiat'   },
    { id:'venmo',     name:'Venmo',             icon:'fa-v',                color:'#3D95CE', min:20,  fee:'1.9%',    time:'Instant',  type:'fiat'   },
    { id:'zelle',     name:'Zelle',             icon:'fa-z',                color:'#6D1ED4', min:20,  fee:'0%',      time:'Instant',  type:'fiat'   },
    { id:'sepa',      name:'SEPA (EU)',         icon:'fa-euro-sign',        color:'#003399', min:20,  fee:'0.5%',    time:'1 day',    type:'fiat'   },
    { id:'card',      name:'Debit/Credit Card', icon:'fa-credit-card',      color:'#8B5CF6', min:20,  fee:'3%',      time:'Instant',  type:'fiat'   }
  ]);

  /* ---------------- withdraw methods (8) ---------------- */
  window.WITHDRAW_METHODS = Object.freeze([
    { id:'bank',    name:'Bank Transfer',     icon:'fa-university',       color:'#1A1F71', min:50,  fee:'$5',      time:'1-3 days', type:'fiat'   },
    { id:'wire',    name:'Wire Transfer',     icon:'fa-building-columns', color:'#0A0E2A', min:100, fee:'$15',     time:'1-2 days', type:'fiat'   },
    { id:'crypto',  name:'Crypto',            icon:'fa-bitcoin-sign',     color:'#F7931A', min:10,  fee:'Network', time:'Instant',  type:'crypto' },
    { id:'cashapp', name:'Cash App',          icon:'fa-dollar-sign',      color:'#00D632', min:20,  fee:'2%',      time:'Instant',  type:'fiat'   },
    { id:'paypal',  name:'PayPal',            icon:'fa-paypal',           color:'#003087', min:20,  fee:'3%',      time:'1 day',    type:'fiat'   },
    { id:'revolut', name:'Revolut',           icon:'fa-r',                color:'#0666EB', min:20,  fee:'1%',      time:'Instant',  type:'fiat'   },
    { id:'sepa',    name:'SEPA (EU)',         icon:'fa-euro-sign',        color:'#003399', min:20,  fee:'0.5%',    time:'1 day',    type:'fiat'   },
    { id:'card',    name:'Debit/Credit Card', icon:'fa-credit-card',      color:'#8B5CF6', min:20,  fee:'3%',      time:'1-3 days', type:'fiat'   }
  ]);

  /* ---------------- buy-crypto payment methods (12) ---------------- */
  window.BUY_PAYMENT_METHODS = Object.freeze([
    { id:'cashapp',   name:'Cash App',                 icon:'fa-dollar-sign', color:'#00D632' },
    { id:'applepay',  name:'Apple Pay',                icon:'fa-apple',       color:'#111111' },
    { id:'googlepay', name:'Google Pay',               icon:'fa-google',      color:'#4285F4' },
    { id:'paypal',    name:'PayPal',                   icon:'fa-paypal',      color:'#003087' },
    { id:'bank',      name:'US Bank Transfer',         icon:'fa-university',  color:'#1A1F71' },
    { id:'revolut',   name:'Revolut',                  icon:'fa-r',           color:'#0666EB' },
    { id:'sepa',      name:'European Banks (SEPA)',    icon:'fa-euro-sign',   color:'#003399' },
    { id:'au',        name:'Australian Banks (PayID)', icon:'fa-dollar-sign', color:'#00843D' },
    { id:'card',      name:'Debit/Credit Card',        icon:'fa-credit-card', color:'#8B5CF6' },
    { id:'venmo',     name:'Venmo',                    icon:'fa-v',           color:'#3D95CE' },
    { id:'zelle',     name:'Zelle',                    icon:'fa-z',           color:'#6D1ED4' },
    { id:'skrill',    name:'Skrill',                   icon:'fa-s',           color:'#6D1ED4' }
  ]);

  /* ---------------- investment plans ---------------- */
  window.INVESTMENT_PLANS = Object.freeze({
    starter: { id:'starter', name:'Starter', min:1000,   max:10000,   roi:20, days:7, active:true, range:'$1,000 – $10,000' },
    growth:  { id:'growth',  name:'Growth',  min:10001,  max:100000,  roi:30, days:7, active:true, range:'$10,001 – $100,000' },
    premium: { id:'premium', name:'Premium', min:100001, max:1000000, roi:50, days:7, active:true, range:'$100,001 – $1,000,000' }
  });

  /* ---------------- default admins ---------------- */
  window.DEFAULT_ADMINS = Object.freeze([
    { id:'adm_super',   name:'Alex Rivera', email:'admin@investr-tfxcrypto.com',   password:'Admin123!',   role:'Super Admin',   twoFactor:true,  active:true, createdAt:'2025-01-01' },
    { id:'adm_finance', name:'Jordan Lee',  email:'finance@investr-tfxcrypto.com', password:'Finance123!', role:'Finance',       twoFactor:true,  active:true, createdAt:'2025-01-15' },
    { id:'adm_support', name:'Sam Chen',    email:'support@investr-tfxcrypto.com', password:'Support123!', role:'Support Agent', twoFactor:false, active:true, createdAt:'2025-02-01' }
  ]);

  /* ---------------- default platform settings ---------------- */
  window.DEFAULT_SETTINGS = Object.freeze({
    platformName: 'Investr-tfxCrypto',
    supportEmail: 'support@investr-tfxcrypto.com',
    supportPhone: '+1 (555) 000-0000',
    maintenanceMode: false,
    registrationEnabled: true,
    depositsEnabled: true,
    withdrawalsEnabled: true,
    investmentsEnabled: true,
    referralEnabled: true,
    referralRate: 0.10,
    referralMinInvestment: 1000,
    minWithdrawal: 10,
    maxDailyWithdrawal: 100000,
    autoApproveWithdrawalThreshold: 500,
    twoPersonThreshold: 10000,
    tradingFeeMaker: 0.001,
    tradingFeeTaker: 0.001,
    buyCryptoFee: 0.02,
    investmentPlans: {
      starter: { name:'Starter', min:1000,   max:10000,   roi:20, days:7, active:true },
      growth:  { name:'Growth',  min:10001,  max:100000,  roi:30, days:7, active:true },
      premium: { name:'Premium', min:100001, max:1000000, roi:50, days:7, active:true }
    }
  });

  /* ---------------- referral rate ---------------- */
  window.REFERRAL_COMMISSION_RATE = 0.10;   // 10% of first investment

  /* ---------------- realtime channel names ---------------- */
  window.CHANNELS = Object.freeze({
    userTx:        function (id) { return 'user:' + id + ':transactions'; },
    userNotif:     function (id) { return 'user:' + id + ':notifications'; },
    userWallets:   function (id) { return 'user:' + id + ':wallets'; },
    adminWd:       'admin:withdrawals',
    adminKyc:      'admin:kyc',
    adminApprovals:'admin:approvals',
    supportChat:   function (id) { return 'support:' + id; }
  });

  /* ---------------- demo password (used by seed + auth views) ---------------- */
  window.DEMO_USER_PASSWORD = 'Password123';

})();