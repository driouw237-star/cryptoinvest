/* ============================================================
   DB-SUPABASE — cache-first adapter for the Supabase backend
   ------------------------------------------------------------
   Load order: AFTER supabase-client.js and db-local.js, BEFORE db.js.

   Design:
     • Reads are SYNCHRONOUS from an in-memory cache.
     • Writes are OPTIMISTIC — cache first, then Edge Function/RPC.
     • Realtime (realtime-service.js) keeps the cache fresh.
     • Failures roll back the optimistic change + re-hydrate.

   Contract: matches window.DB_LOCAL's method surface exactly so
   views don't change between modes.
   ============================================================ */

(function () {
  'use strict';
  if (window.APP_CONFIG.MODE !== 'supabase') return;
  if (!window.supabaseClient) {
    console.error('[db-sb] supabase-client.js not loaded');
    return;
  }

  var sb = window.supabaseClient;
  var Models = window.Models;
  var Fmt = window.Fmt;
  var U = window.Utils;
  var CHANNELS = window.CHANNELS;

  /* ── In-memory cache ──────────────────────────────────────── */
  var cache = {
    users: new Map(),
    usersByEmail: new Map(),
    usersByReferral: new Map(),
    schedules: new Map(),
    notificationsByUser: new Map(),
    referralLedger: new Map(),
    settings: {},
    admin: {
      withdrawalQueue: [],
      kycQueue: [],
      approvals: [],
      actions: []
    },
    ready: false
  };

  /* ── Enum maps: DB → legacy shape ─────────────────────────── */
  var KYC_IN  = { unsubmitted:'Unverified', pending:'Pending', verified:'Verified', rejected:'Rejected' };
  var USR_IN  = { pending_verification:'Active', active:'Active', suspended:'Suspended', closed:'Banned' };
  var TX_KIND = {
    deposit:'deposit', withdrawal:'withdrawal', investment:'invest',
    payout:'payout', referral_commission:'referral',
    trade_buy:'order', trade_sell:'order',
    adjustment:'adjustment', refund:'refund', fee:'fee'
  };
  var TX_STATUS = { completed:'Completed', pending:'Pending', failed:'Failed', reversed:'Failed' };

  function txnToLegacy(t) {
    var sign = t.direction === 'debit' ? -1 : 1;
    return {
      id: t.id,
      type: TX_KIND[t.kind] || t.kind,
      asset: t.currency,
      amount: sign * Number(t.amount),
      value: sign * Number(t.amount),
      status: TX_STATUS[t.status] || t.status,
      date: t.created_at ? new Date(t.created_at).toLocaleString('en-US') : '',
      note: (t.metadata && t.metadata.note) || ''
    };
  }

  function notifToLegacy(n) {
    return {
      id: n.id,
      type: n.kind || 'info',
      title: n.title || 'Notification',
      desc: n.message || '',
      time: n.created_at ? Fmt.relativeTime(new Date(n.created_at).getTime()) : 'Just now',
      read: !!n.is_read
    };
  }

  function schedToLegacy(s) {
    var baseTs = s.started_at ? new Date(s.started_at).getTime() : Date.now();
    var planName = (s.plan && s.plan.name) || s.plan_name || 'Starter';
    var days = Array.isArray(s.days) ? s.days : [];
    return {
      id: s.id,
      userId: s.user_id,
      planId: (s.plan && s.plan.code) || s.plan_id || 'starter',
      planName: planName,
      principal: Number(s.principal),
      roi: Number(s.roi_percent),
      totalReturn: Number(s.principal) + Number(s.total_roi),
      dailyAmount: days[0] ? Number(days[0].amount) : 0,
      startDate: s.started_at ? new Date(s.started_at).toLocaleString('en-US') : '',
      startTimestamp: baseTs,
      status: s.status,
      days: days.map(function (d) {
        var ts = baseTs + d.day * 86400000;
        return {
          dayNumber: d.day,
          amount: Number(d.amount),
          payoutTimestamp: ts,
          dateLabel: Fmt.dateLabel(ts),
          paid: !!d.paid,
          paidAt: d.paid_at || null
        };
      }),
      completedAt: s.completed_at || null
    };
  }

  function walletRowsToObj(rows) {
    var o = { spot:{}, funding:{}, futures:{}, earn:{}, margin:{} };
    (rows || []).forEach(function (r) {
      if (!o[r.kind]) o[r.kind] = {};
      o[r.kind][r.currency] = Number(r.balance) || 0;
    });
    return o;
  }

  /* ── Hydration ───────────────────────────────────────────── */
  async function hydrateUser(row) {
    if (!row) return null;
    var [w, t, n, refs] = await Promise.all([
      sb.schema('app').from('wallets').select('kind,currency,balance').eq('user_id', row.id),
      sb.schema('app').from('transactions').select('*').eq('user_id', row.id)
        .order('created_at', { ascending: false }).limit(200),
      sb.schema('app').from('notifications').select('*').eq('user_id', row.id)
        .order('created_at', { ascending: false }).limit(100),
      sb.schema('app').from('referral_ledger').select('*').eq('referrer_id', row.id)
    ]);

    var user = Models.normalizeUser({
      id: row.id,
      name: row.full_name || (row.email || '').split('@')[0],
      email: row.email,
      password: '',
      federalCode: 'ITFX-' + String(row.id).slice(0, 4).toUpperCase(),
      joinDate: row.created_at ? row.created_at.slice(0, 10) : '',
      kycStatus: KYC_IN[row.kyc_status] || 'Unverified',
      status: USR_IN[row.status] || 'Active',
      twoFactorEnabled: !!row.two_fa_enabled,
      antiPhishingCode: '',
      country: 'United States',
      balanceVisible: true,
      referralCode: row.referral_code || '',
      referralCommission: (refs.data || []).reduce(function (a, r) { return a + Number(r.amount); }, 0),
      referredBy: row.referred_by || null,
      firstInvestmentMade: !!row.has_invested,
      totalEarned: 0,
      forcePasswordChange: false,
      wallets: walletRowsToObj(w.data || []),
      investments: [],
      transactions: (t.data || []).map(txnToLegacy),
      devices: [],
      loginHistory: [],
      bankAccounts: [],
      creditCards: [],
      withdrawalWhitelist: [],
      notifications: (n.data || []).map(notifToLegacy),
      adminNotes: [],
      referrals: []
    });
    user.role = row.role;

    cache.users.set(row.id, user);
    cache.usersByEmail.set((row.email || '').toLowerCase(), row.id);
    if (row.referral_code) cache.usersByReferral.set(row.referral_code.toUpperCase(), row.id);
    cache.notificationsByUser.set(row.id, user.notifications);

    if ((refs.data || []).length) {
      cache.referralLedger.set(row.id, refs.data);
    }

    return user;
  }

  async function hydrateAll() {
    var [uRes, sRes, rRes, wq, kyc, pa, set] = await Promise.all([
      sb.schema('app').from('users').select('*'),
      sb.schema('app').from('investment_schedules').select('*, plan:plan_id(code,name)'),
      sb.schema('app').from('referral_ledger').select('*').order('created_at', { ascending: false }),
      sb.schema('app').from('withdrawal_queue').select('*').order('created_at', { ascending: false }),
      sb.schema('app').from('kyc_documents').select('*').eq('status', 'pending'),
      sb.schema('admin').from('pending_approvals').select('*').eq('status', 'pending'),
      sb.schema('config').from('settings').select('key,value,is_secret')
    ]);

    cache.users.clear();
    cache.usersByEmail.clear();
    cache.usersByReferral.clear();
    cache.notificationsByUser.clear();
    cache.referralLedger.clear();

    await Promise.all((uRes.data || []).map(hydrateUser));

    cache.schedules.clear();
    (sRes.data || []).forEach(function (s) {
      cache.schedules.set(s.id, schedToLegacy(s));
    });

    cache.admin.withdrawalQueue = (wq.data || []).map(function (r) {
      return {
        id: r.id,
        userId: r.user_id,
        userName: (cache.users.get(r.user_id) || {}).name || '',
        userEmail: (cache.users.get(r.user_id) || {}).email || '',
        amount: Number(r.amount),
        asset: 'USDT',
        method: r.method,
        destination: typeof r.destination === 'object' ? JSON.stringify(r.destination) : String(r.destination || ''),
        status: r.status === 'pending' ? 'Pending'
              : r.status === 'needs_second' ? 'Needs Second'
              : r.status === 'approved' ? 'Approved'
              : r.status === 'rejected' ? 'Rejected'
              : 'Paid',
        date: r.created_at ? new Date(r.created_at).toLocaleString('en-US') : '',
        processedAt: r.approved_at || '',
        raw: r
      };
    });

    cache.admin.kycQueue = (kyc.data || []).map(function (r) {
      return {
        id: r.id,
        userId: r.user_id,
        userName: (cache.users.get(r.user_id) || {}).name || '',
        userEmail: (cache.users.get(r.user_id) || {}).email || '',
        docType: r.doc_type,
        storagePath: r.storage_path,
        status: r.status === 'pending' ? 'Pending'
              : r.status === 'approved' ? 'Approved'
              : 'Rejected',
        submittedAt: r.submitted_at ? new Date(r.submitted_at).toLocaleString('en-US') : '',
        raw: r
      };
    });

    cache.admin.approvals = (pa.data || []).map(function (r) {
      return {
        id: r.id,
        actionType: r.action_type,
        target: r.target_id,
        payload: r.payload,
        description: r.description,
        requestedBy: r.requested_by,
        requestedAt: r.requested_at ? new Date(r.requested_at).toLocaleString('en-US') : '',
        status: r.status === 'pending' ? 'Pending'
              : r.status === 'approved' ? 'Approved'
              : 'Rejected',
        raw: r
      };
    });

    var st = {};
    (set.data || []).forEach(function (r) { st[r.key] = r.value; });
    cache.settings = stToLegacy(st);

    cache.ready = true;
    return true;
  }

  /* ── Settings bridge ──────────────────────────────────────── */
  var SET_MAP = {
    platformName: 'platform.name',
    supportEmail: 'platform.supportEmail',
    supportPhone: 'platform.supportPhone',
    maintenanceMode: 'platform.maintenanceMode',
    registrationEnabled: 'registration.enabled',
    depositsEnabled: 'deposits.enabled',
    withdrawalsEnabled: 'withdrawals.enabled',
    investmentsEnabled: 'investments.enabled',
    referralEnabled: 'referrals.enabled',
    referralRate: 'referral.rate',
    referralMinInvestment: 'referral.minFirstInvest',
    minWithdrawal: 'withdrawal.minimum',
    maxDailyWithdrawal: 'withdrawal.dailyLimit',
    twoPersonThreshold: 'withdrawal.twoPersonThreshold',
    tradingFeeMaker: 'trading.makerFee',
    tradingFeeTaker: 'trading.takerFee',
    buyCryptoFee: 'trading.buyCryptoFee'
  };
  function stToLegacy(flat) {
    var out = {};
    Object.keys(SET_MAP).forEach(function (k) {
      if (flat[SET_MAP[k]] != null) out[k] = flat[SET_MAP[k]];
    });
    return out;
  }

  /* ── Cache deltas ─────────────────────────────────────────── */
  function applyWalletDelta(userId, kind, ccy, delta) {
    var u = cache.users.get(userId);
    if (!u) return;
    if (!u.wallets[kind]) u.wallets[kind] = {};
    u.wallets[kind][ccy] = (Number(u.wallets[kind][ccy]) || 0) + delta;
  }
  function addLocalTx(userId, tx) {
    var u = cache.users.get(userId);
    if (u) u.transactions.unshift(tx);
    return tx;
  }
  function removeLocalTx(userId, tempId) {
    var u = cache.users.get(userId);
    if (u) u.transactions = u.transactions.filter(function (x) { return x.id !== tempId; });
  }

  /* ── post_transaction dispatcher ──────────────────────────── */
  async function postTransaction(userId, kind, ccy, direction, amount, ref, txKind, metadata) {
    var r = await sb.schema('app').rpc('post_transaction', {
      p_user_id: userId,
      p_wallet_kind: kind,
      p_currency: ccy,
      p_direction: direction,
      p_kind: txKind,
      p_amount: amount,
      p_reference: ref,
      p_metadata: metadata || {}
    });
    if (r.error) throw r.error;
    return r.data;
  }

  function dispatchMutation(userId, wallet, ccy, signed, note, txType) {
    var dir = signed >= 0 ? 'credit' : 'debit';
    var amt = Math.abs(signed);
    var ref = 'U-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);

    switch (txType) {
      case 'invest':
      case 'withdrawal':
        return Promise.resolve(null);

      case 'order':
        return postTransaction(userId, wallet, ccy, dir, amt, ref,
          ccy === 'USDT' ? 'trade_sell' : 'trade_buy',
          { note: note });

      case 'transfer':
        return postTransaction(userId, wallet, ccy, dir, amt, ref,
          'adjustment', { note: note, source: 'transfer' });

      case 'deposit':
      default:
        return postTransaction(userId, wallet, ccy, dir, amt, ref,
          'deposit', { note: note });
    }
  }

  /* ============================================================
     PUBLIC DB_SUPABASE OBJECT
     ============================================================ */
  var DB = {

    _cache: cache,
    _hydrate: hydrateAll,

    hydrateOne: async function (userId) {
      var r = await sb.schema('app').from('users').select('*').eq('id', userId).single();
      if (!r.data) return null;
      return hydrateUser(r.data);
    },

    /* ============================================================
       USERS
       ============================================================ */
    users: {

      list: function () { return Array.from(cache.users.values()); },

      getById: function (id) { return cache.users.get(id) || null; },

      getByEmail: function (email) {
        var uid = cache.usersByEmail.get(String(email || '').toLowerCase());
        return uid ? cache.users.get(uid) || null : null;
      },

      getByPhone: function () { return null; },

      getByReferralCode: function (code) {
        var uid = cache.usersByReferral.get(String(code || '').toUpperCase());
        return uid ? cache.users.get(uid) || null : null;
      },

      create: function () {
        throw new Error('Use AuthService.signUp');
      },

      update: function (id, patch) {
        var u = cache.users.get(id);
        if (!u) return null;

        var dbFields = {};
        Object.keys(patch || {}).forEach(function (k) {
          if (k === 'name') dbFields.full_name = patch[k];
          else if (k === 'twoFactorEnabled') dbFields.two_fa_enabled = !!patch[k];
          else if (k === 'phone') dbFields.phone = patch[k];
          else if (k === 'kycStatus' && patch[k] === 'Pending') dbFields.kyc_status = 'pending';
          else if (k === 'kycStatus' && patch[k] === 'Verified') dbFields.kyc_status = 'verified';
          else if (k === 'kycStatus' && patch[k] === 'Rejected') dbFields.kyc_status = 'rejected';
        });

        Object.assign(u, patch);

        if (Object.keys(dbFields).length) {
          sb.schema('app').from('users').update(dbFields).eq('id', id).then(function (r) {
            if (r.error) {
              console.error('[db.update] failed:', r.error);
              if (window.Toast) Toast.error('Save failed — reloading');
              hydrateAll();
            }
          });
        }
        return u;
      },

      delete: function () {
        if (window.Toast) Toast.error('Use admin panel to close accounts');
        return false;
      },

      search: function (q) {
        q = String(q || '').toLowerCase();
        return Array.from(cache.users.values()).filter(function (u) {
          return (u.name + ' ' + u.email + ' ' + (u.referralCode || '')).toLowerCase().indexOf(q) >= 0;
        });
      },

      filter: function (opts) {
        opts = opts || {};
        return Array.from(cache.users.values()).filter(function (u) {
          if (opts.kyc && opts.kyc !== 'all' && u.kycStatus !== opts.kyc) return false;
          if (opts.status && opts.status !== 'all' && u.status !== opts.status) return false;
          if (opts.minBalance != null) {
            var bal = Models.getTotalBalance(u);
            if (bal < opts.minBalance) return false;
          }
          return true;
        });
      },

      addTag: function () { /* not in schema */ },
      removeTag: function () { /* */ },
      getTags: function () { return []; }
    },

    /* ============================================================
       TRANSACTIONS
       ============================================================ */
    transactions: {
      listByUser: function (uid) {
        var u = cache.users.get(uid);
        return u ? u.transactions.slice() : [];
      },

      listAll: function () {
        var out = [];
        cache.users.forEach(function (u) {
          u.transactions.forEach(function (t) {
            out.push(Object.assign({}, t, {
              userName: u.name, userEmail: u.email, userId: u.id
            }));
          });
        });
        return out.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      },

      create: function () { throw new Error('Use wallets.credit/debit'); },
      update: function () { return null; },
      delete: function () { return false; },

      filter: function (opts) {
        opts = opts || {};
        var all = this.listAll();
        return all.filter(function (t) {
          if (opts.type && opts.type !== 'all' && t.type !== opts.type) return false;
          if (opts.search) {
            var q = opts.search.toLowerCase();
            if ((t.userName + ' ' + t.id + ' ' + t.asset).toLowerCase().indexOf(q) < 0) return false;
          }
          return true;
        });
      }
    },

    /* ============================================================
       WALLETS
       ============================================================ */
    wallets: {

      get: function (userId, kind) {
        var u = cache.users.get(userId);
        return u && u.wallets[kind] ? Object.assign({}, u.wallets[kind]) : {};
      },

      set: function () { throw new Error('Use post_transaction'); },

      credit: function (userId, kind, ccy, amount, note, txType) {
        var tempId = 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        var optimistic = addLocalTx(userId, {
          id: tempId, type: txType || 'deposit', asset: ccy,
          amount: +amount, value: +amount, status: 'Pending',
          date: Fmt.now(), note: note || ''
        });
        applyWalletDelta(userId, kind, ccy, +amount);

        dispatchMutation(userId, kind, ccy, +amount, note || '', txType)
          .then(function (real) {
            removeLocalTx(userId, tempId);
            if (real) addLocalTx(userId, txnToLegacy(real));
          })
          .catch(function (err) {
            console.error('[credit] failed:', err);
            applyWalletDelta(userId, kind, ccy, -amount);
            removeLocalTx(userId, tempId);
            if (window.Toast) Toast.error('Sync failed: ' + (err.message || 'retry'));
          });

        return optimistic;
      },

      debit: function (userId, kind, ccy, amount, note, txType) {
        var u = cache.users.get(userId);
        var have = u && u.wallets[kind] ? Number(u.wallets[kind][ccy]) || 0 : 0;
        if (have < amount) return null;

        var tempId = 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        var optimistic = addLocalTx(userId, {
          id: tempId, type: txType || 'withdrawal', asset: ccy,
          amount: -amount, value: -amount, status: 'Pending',
          date: Fmt.now(), note: note || ''
        });
        applyWalletDelta(userId, kind, ccy, -amount);

        dispatchMutation(userId, kind, ccy, -amount, note || '', txType)
          .then(function (real) {
            removeLocalTx(userId, tempId);
            if (real) addLocalTx(userId, txnToLegacy(real));
          })
          .catch(function (err) {
            console.error('[debit] failed:', err);
            applyWalletDelta(userId, kind, ccy, +amount);
            removeLocalTx(userId, tempId);
            if (window.Toast) Toast.error('Sync failed: ' + (err.message || 'retry'));
          });

        return optimistic;
      },

      transfer: function (userId, from, to, ccy, amount) {
        var u = cache.users.get(userId);
        var have = u && u.wallets[from] ? Number(u.wallets[from][ccy]) || 0 : 0;
        if (have < amount || from === to) return false;

        applyWalletDelta(userId, from, ccy, -amount);
        applyWalletDelta(userId, to, ccy, +amount);

        Promise.all([
          postTransaction(userId, from, ccy, 'debit', amount, 'T-' + Date.now() + '-a', 'adjustment', { source: 'transfer' }),
          postTransaction(userId, to, ccy, 'credit', amount, 'T-' + Date.now() + '-b', 'adjustment', { source: 'transfer' })
        ]).catch(function (err) {
          console.error('[transfer] failed:', err);
          applyWalletDelta(userId, from, ccy, +amount);
          applyWalletDelta(userId, to, ccy, -amount);
          if (window.Toast) Toast.error('Transfer failed — reloading');
          hydrateAll();
        });
        return true;
      }
    },

    /* ============================================================
       INVESTMENTS
       ============================================================ */
    investments: {

      listByUser: function (uid) {
        return Array.from(cache.schedules.values()).filter(function (s) { return s.userId === uid; });
      },

      listAll: function () { return Array.from(cache.schedules.values()); },

      create: function (userId, schedule) {
        var planCode = schedule.planId || 'starter';
        var amount = Number(schedule.principal);
        var tempId = 'opt_' + Date.now();

        var optimistic = schedToLegacy(Object.assign({}, schedule, {
          id: tempId,
          user_id: userId,
          started_at: new Date().toISOString(),
          roi_percent: schedule.roi,
          total_roi: schedule.totalReturn - schedule.principal,
          plan: { code: planCode, name: schedule.planName },
          days: (schedule.days || []).map(function (d) {
            return { day: d.dayNumber, amount: d.amount, paid: false };
          })
        }));
        cache.schedules.set(tempId, optimistic);

        window.invokeFn('user-create-investment',
          { plan_code: planCode, amount: amount },
          { idempotencyKey: 'inv-' + userId + '-' + Date.now() }
        ).then(function (r) {
          cache.schedules.delete(tempId);
          return sb.schema('app').from('investment_schedules')
            .select('*, plan:plan_id(code,name)')
            .eq('id', r.schedule_id).single()
            .then(function (res) {
              if (res.data) cache.schedules.set(res.data.id, schedToLegacy(res.data));
              return hydrateUser(({
                id: userId,
                email: (cache.users.get(userId) || {}).email || '',
                full_name: (cache.users.get(userId) || {}).name || ''
              }));
            });
        }).catch(function (err) {
          console.error('[invest] failed:', err);
          cache.schedules.delete(tempId);
          if (window.Toast) Toast.error('Investment failed: ' + (err.message || 'retry'));
          hydrateAll();
        });

        return optimistic;
      },

      update: function () { throw new Error('Use adminEf.forceComplete'); },

      processDue: function () { return { credits: 0 }; },

      processAllDue: function () {
        return window.invokeFn('cron-process-payouts', {});
      }
    },

    /* ============================================================
       REFERRALS
       ============================================================ */
    referrals: {
      getCode: function (uid) {
        var u = cache.users.get(uid);
        return u ? (u.referralCode || '') : '';
      },

      getByCode: function (code) { return DB.users.getByReferralCode(code); },

      listReferrals: function (uid) {
        var u = cache.users.get(uid);
        return u ? (u.referrals || []).slice() : [];
      },

      registerReferral: function () { return false; },
      payFirstInvestmentCommission: function () { return { paid: false, reason: 'server_side' }; },

      ledger: function (uid) {
        var rows = cache.referralLedger.get(uid) || [];
        return rows.map(function (r) {
          return {
            id: String(r.id),
            referrerId: r.referrer_id,
            referralName: '',
            referralUserId: r.referee_id,
            firstInvestment: Number(r.source_amount),
            commission: Number(r.amount),
            planName: 'First Investment',
            date: new Date(r.created_at).toLocaleString('en-US')
          };
        });
      }
    },

    /* ============================================================
       AUTH (user)
       ============================================================ */
    auth: {
      login: function () { throw new Error('Use AuthService.signIn'); },
      register: function () { throw new Error('Use AuthService.signUp'); },
      logout: function () { return window.AuthService.signOut(); },
      getCurrentUser: function () { return window.AuthService.currentUser(); },
      setCurrentUser: function () { /* no-op */ }
    },

    /* ============================================================
       ADMIN
       ============================================================ */
    admin: {

      login: function () { throw new Error('Use AuthService.adminSignIn'); },
      logout: function () { return window.AuthService.adminSignOut(); },
      getCurrentAdmin: function () { return window.AuthService.currentAdmin(); },
      listAll: function () {
        return Array.from(cache.users.values()).filter(function (u) {
          return u.role && u.role !== 'user';
        });
      },
      update: function () { throw new Error('Use adminEf.suspendUser'); },

      withdrawalQueue: {
        list: function () { return cache.admin.withdrawalQueue.slice(); },

        add: function () { return null; },

        approve: function (id) {
          var wq = cache.admin.withdrawalQueue.find(function (x) { return x.id === id; });
          if (!wq) return null;
          var before = wq.status;
          wq.status = 'Approved';

          window.invokeFn('admin-approve-withdrawal',
            { withdrawal_id: id, approve: true, mark_paid: false },
            { idempotencyKey: 'wd-appr-' + id + '-' + Date.now() }
          ).then(function (r) {
            if (r.withdrawal) Object.assign(wq, { raw: r.withdrawal });
            hydrateAll();
          }).catch(function (err) {
            console.error('[admin-approve-withdrawal]', err);
            wq.status = before;
            if (window.Toast) Toast.error('Approve failed: ' + (err.message || 'retry'));
          });
          return wq;
        },

        reject: function (id, reason) {
          var wq = cache.admin.withdrawalQueue.find(function (x) { return x.id === id; });
          if (!wq) return null;
          var before = wq.status;
          wq.status = 'Rejected';

          window.invokeFn('admin-approve-withdrawal',
            { withdrawal_id: id, approve: false, reason: reason || 'Rejected by admin' },
            { idempotencyKey: 'wd-rej-' + id + '-' + Date.now() }
          ).then(function () {
            hydrateAll();
          }).catch(function (err) {
            console.error('[admin-reject]', err);
            wq.status = before;
            if (window.Toast) Toast.error('Reject failed: ' + (err.message || 'retry'));
          });
          return wq;
        }
      },

      kycQueue: {
        list: function () { return cache.admin.kycQueue.slice(); },

        add: function () { return null; },

        approve: function (id) {
          var row = cache.admin.kycQueue.find(function (x) { return x.id === id; });
          if (!row) return null;
          var before = row.status;
          row.status = 'Approved';

          window.invokeFn('admin-review-kyc', { doc_id: id, approve: true })
            .then(function () { hydrateAll(); })
            .catch(function (err) {
              console.error('[admin-review-kyc]', err);
              row.status = before;
              if (window.Toast) Toast.error('Approve failed');
            });
          return row;
        },

        reject: function (id, reason) {
          var row = cache.admin.kycQueue.find(function (x) { return x.id === id; });
          if (!row) return null;
          var before = row.status;
          row.status = 'Rejected';

          window.invokeFn('admin-review-kyc',
            { doc_id: id, approve: false, reason: reason || 'Rejected by admin' })
            .then(function () { hydrateAll(); })
            .catch(function (err) {
              console.error('[admin-review-kyc]', err);
              row.status = before;
              if (window.Toast) Toast.error('Reject failed');
            });
          return row;
        }
      },

      approvals: {
        list: function () { return cache.admin.approvals.slice(); },

        add: function (entry) {
          return sb.schema('admin').rpc('request_approval', {
            p_action_type: entry.actionType,
            p_target_id: (entry.payload && entry.payload.userId) || null,
            p_description: entry.description || '',
            p_payload: entry.payload || {}
          }).then(function (r) {
            if (r.error) throw r.error;
            hydrateAll();
            return r.data;
          });
        },

        approve: function (id) {
          return sb.schema('admin').rpc('approve_action', {
            p_approval_id: id, p_approve: true
          }).then(function (r) {
            if (r.error) return { ok: false, error: r.error.message };
            hydrateAll();
            return { ok: true, entry: r.data };
          });
        },

        reject: function (id, reason) {
          return sb.schema('admin').rpc('approve_action', {
            p_approval_id: id, p_approve: false, p_reason: reason
          }).then(function (r) {
            if (r.error) return { ok: false, error: r.error.message };
            hydrateAll();
            return { ok: true, entry: r.data };
          });
        }
      }
    },

    /* ============================================================
       SETTINGS
       ============================================================ */
    settings: {
      get: function () {
        var defaults = window.DEFAULT_SETTINGS || {};
        return Object.assign({}, defaults, cache.settings);
      },

      update: function (patch) {
        Object.assign(cache.settings, patch);
        var writes = Object.keys(patch).map(function (k) {
          var dbKey = SET_MAP[k];
          if (!dbKey) return Promise.resolve();
          return sb.schema('config').from('settings').upsert({
            key: dbKey,
            value: JSON.stringify(patch[k])
          }, { onConflict: 'key' }).then(function (r) {
            if (r.error) console.warn('[settings] write failed for', dbKey, r.error);
          });
        });
        return Promise.all(writes).then(function () { return DB.settings.get(); });
      }
    },

    /* ============================================================
       NOTIFICATIONS
       ============================================================ */
    notifications: {
      listByUser: function (uid) {
        return (cache.notificationsByUser.get(uid) || []).slice();
      },

      push: function (uid, notif) {
        var local = {
          id: 'local_' + Date.now(),
          type: notif.type || 'info',
          title: notif.title || '',
          desc: notif.desc || '',
          time: 'Just now',
          read: false
        };
        var list = cache.notificationsByUser.get(uid) || [];
        list.unshift(local);
        cache.notificationsByUser.set(uid, list);
        var u = cache.users.get(uid);
        if (u) u.notifications = list;
        return local;
      },

      markRead: function (uid, id) {
        return sb.schema('app').rpc('mark_notification_read', { p_notif_id: id })
          .then(function (r) {
            if (!r.error) {
              var list = cache.notificationsByUser.get(uid) || [];
              list.forEach(function (n) { if (n.id === id) n.read = true; });
              var u = cache.users.get(uid);
              if (u) u.notifications = list;
            }
          });
      },

      markAllRead: function (uid) {
        return sb.schema('app').rpc('mark_all_notifications_read', {})
          .then(function (r) {
            if (!r.error) {
              var list = cache.notificationsByUser.get(uid) || [];
              list.forEach(function (n) { n.read = true; });
              var u = cache.users.get(uid);
              if (u) u.notifications = list;
            }
          });
      },

      remove: function () { /* immutable */ },

      broadcast: function (input) {
        return window.invokeFn('broadcast-notification', {
          title: input.title,
          message: input.body,
          audience: input.target || 'all',
          kind: input.type || 'info'
        }).then(function (r) { hydrateAll(); return r; });
      }
    },

    /* ============================================================
       CHATS (not in schema — stubs)
       ============================================================ */
    chats: {
      listAll: function () { return []; },
      get: function () { return null; },
      getByUser: function () { return null; },
      create: function () { return null; },
      appendMessage: function () { return null; },
      resolve: function () { return null; }
    },

    /* ============================================================
       AUDIT
       ============================================================ */
    audit: {
      log: function () { return null; },
      list: function () { return cache.admin.actions.slice(); },
      filter: function (opts) {
        opts = opts || {};
        return cache.admin.actions.filter(function (l) {
          if (opts.action && opts.action !== 'all' && l.action !== opts.action) return false;
          if (opts.search &&
              (l.action + ' ' + (l.notes || '')).toLowerCase().indexOf(opts.search.toLowerCase()) < 0) return false;
          return true;
        });
      }
    },

    /* ============================================================
       SEED + RESET (no-ops in Supabase mode)
       ============================================================ */
    seed: function () { return { seeded: [], skipped: ['supabase_mode'] }; },
    reset: function () { throw new Error('Data reset not available in Supabase mode'); }
  };

  /* ============================================================
     DUAL-MODE EXTENSIONS
     Match DB_LOCAL's surface so views don't branch on mode.
     ============================================================ */

  DB.withdrawal = {
    request: function (payload) {
      payload = payload || {};
      return window.invokeFn('user-request-withdrawal', {
        method: payload.method,
        destination: payload.destination,
        amount: payload.amount,
        currency: payload.currency || 'USDT'
      }, { idempotencyKey: 'wdr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) });
    }
  };

  DB.kyc = {
    submit: function (file, docType) {
      var fd = new FormData();
      fd.append('doc_type', docType || 'government_id');
      fd.append('document', file);
      return window.invokeFn('user-submit-kyc', fd);
    }
  };

  DB.deposits = {
    initiate: function (payload) {
      return window.invokeFn('user-initiate-deposit', {
        method: payload.method,
        amount: payload.amount,
        currency: payload.currency || 'USD',
        payer_phone: payload.payer_phone || undefined,
        metadata: payload.metadata || {}
      }, { idempotencyKey: 'dep-' + Date.now() });
    }
  };

  DB.adminEf = {
    adjustWallet: function (payload) {
      return window.invokeFn('admin-adjust-wallet', {
        user_id: payload.userId,
        wallet_kind: payload.wallet || 'spot',
        currency: payload.currency || 'USDT',
        amount: payload.amount,
        reason: payload.reason || 'Admin adjustment'
      }, { idempotencyKey: 'adj-' + Date.now() }).then(function (r) {
        hydrateAll();
        return r;
      });
    },
    suspendUser: function (payload) {
      return window.invokeFn('admin-suspend-user', {
        user_id: payload.userId,
        action: payload.action,
        reason: payload.reason || 'Admin action'
      }).then(function (r) {
        hydrateAll();
        return r;
      });
    },
    forceComplete: function (scheduleId, reason) {
      return window.invokeFn('admin-force-complete-investment', {
        schedule_id: scheduleId,
        reason: reason || 'Manual completion'
      }).then(function (r) {
        hydrateAll();
        return r;
      });
    }
  };

  window.DB_SUPABASE = DB;
})();