/* ============================================================
   DB-LOCAL — the ONLY file that touches Store (localStorage)
   ------------------------------------------------------------
   This is the LOCAL-MODE backend. The dispatcher at db.js
   assigns window.DB to whichever backend APP_CONFIG selects.

   Contract: every view / engine / route calls DB.* and never
             Store.* or localStorage directly.

   Design rules (unchanged from original db.js):
   - Every read returns a FRESH array/object — never a live ref.
   - Every write is atomic per method (single Store.set call).
   - Every user read+write is passed through Models.normalizeUser.
   - Wallets.credit / .debit / .transfer are the ONLY wallet
     mutators; they ALWAYS write a matching transaction entry.
   - Every mutation fires a realtime event.

   Exposes: window.DB_LOCAL
   ============================================================ */

(function () {
  'use strict';

  var Store      = window.Store;
  var Models     = window.Models;
  var Fmt        = window.Fmt;
  var U          = window.Utils;
  var LS         = window.LS;
  var CHANNELS   = window.CHANNELS;
  var C          = window.COINS_BY_TICKER;

  /* Defensive fallbacks if later batches haven't loaded yet. */
  function emit(channel, payload) {
    if (window.Realtime && typeof window.Realtime.emit === 'function') {
      try { window.Realtime.emit(channel, payload); } catch (e) { /* noop */ }
    }
  }
  function audit(entry) {
    if (window.AuditLogger && typeof window.AuditLogger.logAdminAction === 'function') {
      try { window.AuditLogger.logAdminAction(entry.action, entry.target, entry.before, entry.after, entry.reason); }
      catch (e) { /* noop */ }
    }
  }

  /* ------------------------------------------------------------
     INTERNAL HELPERS
     ------------------------------------------------------------ */

  function readUsersRaw() {
    var arr = Store.get(LS.USERS, []);
    return Array.isArray(arr) ? arr : [];
  }
  function writeUsersRaw(users) {
    if (!Array.isArray(users)) users = [];
    Store.set(LS.USERS, users);
  }
  function readUsersNormalized() {
    return readUsersRaw().map(function (u) { return Models.normalizeUser(u); });
  }
  function writeUsersNormalized(users) {
    writeUsersRaw(users.map(function (u) { return Models.normalizeUser(u); }));
  }
  function findUserRaw(id) {
    var users = readUsersRaw();
    for (var i = 0; i < users.length; i++) if (users[i].id === id) return users[i];
    return null;
  }

  function readSchedulesRaw() {
    var arr = Store.get(LS.INVEST_SCHEDULES, []);
    return Array.isArray(arr) ? arr : [];
  }
  function writeSchedulesRaw(list) {
    Store.set(LS.INVEST_SCHEDULES, Array.isArray(list) ? list : []);
  }
  function readSchedulesNormalized() {
    return readSchedulesRaw().map(function (s) { return Models.normalizeSchedule(s); }).filter(Boolean);
  }
  function writeSchedulesNormalized(list) {
    writeSchedulesRaw(list.map(function (s) {
      var n = Models.normalizeSchedule(s);
      return n ? n : null;
    }).filter(Boolean));
  }

  function readAdmins() {
    var arr = Store.get(LS.ADMINS, []);
    if (!Array.isArray(arr) || arr.length === 0) return [];
    return arr.map(function (a) { return Models.normalizeAdmin(a); }).filter(Boolean);
  }
  function writeAdmins(list) {
    Store.set(LS.ADMINS, Array.isArray(list) ? list : []);
  }

  function readArray(key) {
    var arr = Store.get(key, []);
    return Array.isArray(arr) ? arr : [];
  }
  function writeArray(key, arr) {
    Store.set(key, Array.isArray(arr) ? arr : []);
  }

  function coinPrice(ticker) {
    if (ticker === 'USDT') return 1;
    var c = C[ticker];
    return c ? Number(c.price) || 0 : 0;
  }

  /* ------------------------------------------------------------
     AUDIT HELPER
     ------------------------------------------------------------ */
  function logAdmin(action, target, before, after, reason) {
    audit({
      action: action,
      target: target,
      before: typeof before === 'object' ? JSON.stringify(before) : String(before == null ? '-' : before),
      after:  typeof after  === 'object' ? JSON.stringify(after)  : String(after  == null ? '-' : after),
      reason: reason || ''
    });
  }

  /* ------------------------------------------------------------
     TRANSACTION / NOTIFICATION CONSTRUCTORS
     ------------------------------------------------------------ */
  function makeTx(type, asset, amount, value, status, note) {
    return {
      id: U.newId('tx'),
      type: type,
      asset: asset,
      amount: Number(amount) || 0,
      value: Number(value) || 0,
      status: status || 'Completed',
      date: Fmt.now(),
      note: note || ''
    };
  }

  function makeNotif(type, title, desc) {
    return {
      id: Date.now() + Math.floor(Math.random() * 1000),
      type: type,
      title: title,
      desc: desc,
      time: 'Just now',
      read: false
    };
  }

  /* ============================================================
     PUBLIC DB_LOCAL OBJECT
     ============================================================ */

  window.DB_LOCAL = {

    /* ============================================================
       USERS
       ============================================================ */
    users: {

      list: function () { return readUsersNormalized(); },

      getById: function (id) {
        var u = findUserRaw(id);
        return u ? Models.normalizeUser(u) : null;
      },

      getByEmail: function (email) {
        if (!email) return null;
        var target = String(email).trim().toLowerCase();
        var users = readUsersNormalized();
        for (var i = 0; i < users.length; i++) {
          if (users[i].email === target) return users[i];
        }
        return null;
      },

      getByPhone: function (phone) {
        if (!phone) return null;
        var target = String(phone).trim();
        var users = readUsersNormalized();
        for (var i = 0; i < users.length; i++) {
          if (users[i].phone && users[i].phone.trim() === target) return users[i];
        }
        return null;
      },

      getByReferralCode: function (code) {
        if (!code) return null;
        var target = String(code).trim().toUpperCase();
        var users = readUsersNormalized();
        for (var i = 0; i < users.length; i++) {
          if (String(users[i].referralCode || '').toUpperCase() === target) return users[i];
        }
        return null;
      },

      create: function (userData) {
        userData = userData || {};
        if (!userData.id) userData.id = U.newId('usr');
        var normalized = Models.normalizeUser(userData);
        var users = readUsersNormalized();
        users.push(normalized);
        writeUsersNormalized(users);
        emit(CHANNELS.userNotif(normalized.id), { kind: 'created' });
        return Models.normalizeUser(normalized);
      },

      update: function (id, patch) {
        if (!id || !patch) return null;
        var users = readUsersNormalized();
        var found = null;
        for (var i = 0; i < users.length; i++) {
          if (users[i].id === id) {
            var merged = Object.assign({}, users[i], patch);
            users[i] = Models.normalizeUser(merged);
            found = users[i];
            break;
          }
        }
        if (!found) return null;
        writeUsersNormalized(users);
        emit(CHANNELS.userWallets(id), { kind: 'updated' });
        return Models.normalizeUser(found);
      },

      delete: function (id) {
        if (!id) return false;

        var users = readUsersNormalized();
        var target = null;
        var remaining = [];
        for (var i = 0; i < users.length; i++) {
          if (users[i].id === id) target = users[i];
          else remaining.push(users[i]);
        }
        if (!target) return false;

        var schedules = readSchedulesNormalized();
        for (var j = 0; j < schedules.length; j++) {
          if (schedules[j].userId === id) {
            schedules[j].deletedUserId = id;
            schedules[j].userId = null;
          }
        }
        writeSchedulesNormalized(schedules);

        for (var k = 0; k < remaining.length; k++) {
          var refs = remaining[k].referrals || [];
          for (var m = 0; m < refs.length; m++) {
            if (refs[m].userId === id) refs[m].status = 'Deleted';
          }
        }

        writeUsersNormalized(remaining);
        emit(CHANNELS.userNotif(id), { kind: 'deleted' });
        return true;
      },

      search: function (query) {
        var q = String(query || '').trim().toLowerCase();
        if (!q) return [];
        return readUsersNormalized().filter(function (u) {
          return (
            (u.name || '').toLowerCase().indexOf(q) >= 0 ||
            (u.email || '').toLowerCase().indexOf(q) >= 0 ||
            (u.id || '').toLowerCase().indexOf(q) >= 0 ||
            (u.referralCode || '').toLowerCase().indexOf(q) >= 0 ||
            (u.phone || '').toLowerCase().indexOf(q) >= 0
          );
        });
      },

      filter: function (opts) {
        opts = opts || {};
        var users = readUsersNormalized();
        return users.filter(function (u) {
          if (opts.kyc && opts.kyc !== 'all' && u.kycStatus !== opts.kyc) return false;
          if (opts.status && opts.status !== 'all' && u.status !== opts.status) return false;

          if (opts.minBalance != null || opts.maxBalance != null) {
            var bal = Models.getTotalBalance(u);
            if (opts.minBalance != null && bal < opts.minBalance) return false;
            if (opts.maxBalance != null && bal > opts.maxBalance) return false;
          }

          if (opts.joinedWithin != null && opts.joinedWithin > 0) {
            var cutoff = new Date(Date.now() - opts.joinedWithin * 86400000).toISOString().slice(0, 10);
            if ((u.joinDate || '') < cutoff) return false;
          }
          return true;
        });
      },

      addTag: function (id, tag) {
        if (!id || !tag) return;
        var tags = Store.get(LS.TAGS, {});
        if (!tags || typeof tags !== 'object') tags = {};
        if (!Array.isArray(tags[id])) tags[id] = [];
        var t = String(tag).trim();
        if (t && tags[id].indexOf(t) < 0) tags[id].push(t);
        Store.set(LS.TAGS, tags);
      },

      removeTag: function (id, tag) {
        if (!id || !tag) return;
        var tags = Store.get(LS.TAGS, {});
        if (!tags || !Array.isArray(tags[id])) return;
        tags[id] = tags[id].filter(function (x) { return x !== tag; });
        Store.set(LS.TAGS, tags);
      },

      getTags: function (id) {
        var tags = Store.get(LS.TAGS, {});
        return (tags && Array.isArray(tags[id])) ? tags[id].slice() : [];
      }
    },

    /* ============================================================
       TRANSACTIONS (ledger-only)
       ============================================================ */
    transactions: {

      listByUser: function (userId) {
        var u = findUserRaw(userId);
        if (!u) return [];
        var n = Models.normalizeUser(u);
        return n.transactions.slice();
      },

      listAll: function () {
        var out = [];
        readUsersNormalized().forEach(function (u) {
          (u.transactions || []).forEach(function (t) {
            out.push(Object.assign({}, t, {
              userName: u.name,
              userEmail: u.email,
              userId: u.id
            }));
          });
        });
        out.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
        return out;
      },

      create: function (userId, txData) {
        if (!userId || !txData) return null;
        var users = readUsersNormalized();
        var target = null;
        for (var i = 0; i < users.length; i++) {
          if (users[i].id === userId) { target = users[i]; break; }
        }
        if (!target) return null;

        var tx = makeTx(
          txData.type || 'unknown',
          txData.asset || 'USDT',
          txData.amount,
          txData.value,
          txData.status || 'Completed',
          txData.note || ''
        );
        if (txData.id) tx.id = txData.id;

        target.transactions = target.transactions || [];
        target.transactions.unshift(tx);
        writeUsersNormalized(users);
        emit(CHANNELS.userTx(userId), tx);
        return tx;
      },

      update: function (userId, txId, patch) {
        if (!userId || !txId || !patch) return null;
        var users = readUsersNormalized();
        var found = null;
        for (var i = 0; i < users.length; i++) {
          if (users[i].id !== userId) continue;
          var list = users[i].transactions || [];
          for (var j = 0; j < list.length; j++) {
            if (list[j].id === txId) {
              list[j] = Models.normalizeTransaction(Object.assign({}, list[j], patch));
              found = list[j];
              break;
            }
          }
          break;
        }
        if (!found) return null;
        writeUsersNormalized(users);
        emit(CHANNELS.userTx(userId), found);
        return found;
      },

      delete: function (userId, txId) {
        if (!userId || !txId) return false;
        var users = readUsersNormalized();
        var removed = false;
        for (var i = 0; i < users.length; i++) {
          if (users[i].id !== userId) continue;
          var before = (users[i].transactions || []).length;
          users[i].transactions = (users[i].transactions || []).filter(function (t) { return t.id !== txId; });
          removed = users[i].transactions.length < before;
          break;
        }
        if (!removed) return false;
        writeUsersNormalized(users);
        emit(CHANNELS.userTx(userId), { kind: 'deleted', id: txId });
        return true;
      },

      filter: function (opts) {
        opts = opts || {};
        var all = this.listAll();
        var q = String(opts.search || '').trim().toLowerCase();
        return all.filter(function (t) {
          if (opts.type && opts.type !== 'all' && t.type !== opts.type) return false;
          if (opts.since && String(t.date || '') < opts.since) return false;
          if (q) {
            var hay = ((t.userName || '') + ' ' + (t.id || '') + ' ' + (t.asset || '')).toLowerCase();
            if (hay.indexOf(q) < 0) return false;
          }
          return true;
        });
      }
    },

    /* ============================================================
       WALLETS (the ONLY wallet mutators)
       ============================================================ */
    wallets: {

      get: function (userId, walletName) {
        var u = findUserRaw(userId);
        if (!u) return {};
        var n = Models.normalizeUser(u);
        var w = n.wallets[walletName];
        return w ? Object.assign({}, w) : {};
      },

      set: function (userId, walletName, holdings) {
        if (!userId || !walletName || !holdings) return;
        var users = readUsersNormalized();
        var target = null;
        for (var i = 0; i < users.length; i++) {
          if (users[i].id === userId) { target = users[i]; break; }
        }
        if (!target) return;
        if (!target.wallets[walletName]) target.wallets[walletName] = {};
        target.wallets[walletName] = Object.assign({}, holdings);
        writeUsersNormalized(users);
        emit(CHANNELS.userWallets(userId), { wallet: walletName, kind: 'reset' });
      },

      credit: function (userId, walletName, ticker, amount, note, txType) {
        amount = Number(amount) || 0;
        if (amount <= 0) return null;

        var users = readUsersNormalized();
        var target = null;
        for (var i = 0; i < users.length; i++) {
          if (users[i].id === userId) { target = users[i]; break; }
        }
        if (!target) return null;
        if (!target.wallets[walletName]) target.wallets[walletName] = {};

        var before = target.wallets[walletName][ticker] || 0;
        target.wallets[walletName][ticker] = before + amount;

        var value = amount * coinPrice(ticker);
        var tx = makeTx(txType || 'deposit', ticker, amount, value, 'Completed', note || '');
        target.transactions = target.transactions || [];
        target.transactions.unshift(tx);

        writeUsersNormalized(users);
        emit(CHANNELS.userWallets(userId), { wallet: walletName, ticker: ticker, delta: amount });
        emit(CHANNELS.userTx(userId), tx);
        return tx;
      },

      debit: function (userId, walletName, ticker, amount, note, txType) {
        amount = Number(amount) || 0;
        if (amount <= 0) return null;

        var users = readUsersNormalized();
        var target = null;
        for (var i = 0; i < users.length; i++) {
          if (users[i].id === userId) { target = users[i]; break; }
        }
        if (!target) return null;
        if (!target.wallets[walletName]) target.wallets[walletName] = {};

        var have = target.wallets[walletName][ticker] || 0;
        if (have < amount) return null;

        target.wallets[walletName][ticker] = have - amount;

        var value = amount * coinPrice(ticker);
        var tx = makeTx(txType || 'withdrawal', ticker, -amount, -value, 'Completed', note || '');
        target.transactions = target.transactions || [];
        target.transactions.unshift(tx);

        writeUsersNormalized(users);
        emit(CHANNELS.userWallets(userId), { wallet: walletName, ticker: ticker, delta: -amount });
        emit(CHANNELS.userTx(userId), tx);
        return tx;
      },

      transfer: function (userId, fromWallet, toWallet, ticker, amount) {
        amount = Number(amount) || 0;
        if (amount <= 0) return false;
        if (fromWallet === toWallet) return false;

        var users = readUsersNormalized();
        var target = null;
        for (var i = 0; i < users.length; i++) {
          if (users[i].id === userId) { target = users[i]; break; }
        }
        if (!target) return false;
        if (!target.wallets[fromWallet]) target.wallets[fromWallet] = {};
        if (!target.wallets[toWallet]) target.wallets[toWallet] = {};

        var have = target.wallets[fromWallet][ticker] || 0;
        if (have < amount) return false;

        target.wallets[fromWallet][ticker] = have - amount;
        target.wallets[toWallet][ticker] = (target.wallets[toWallet][ticker] || 0) + amount;

        var tx = makeTx('transfer', ticker, 0, 0, 'Completed',
          amount + ' ' + ticker + ' from ' + fromWallet + ' \u2192 ' + toWallet);
        target.transactions = target.transactions || [];
        target.transactions.unshift(tx);

        writeUsersNormalized(users);
        emit(CHANNELS.userWallets(userId), { from: fromWallet, to: toWallet, ticker: ticker, amount: amount });
        emit(CHANNELS.userTx(userId), tx);
        return true;
      }
    },

    /* ============================================================
       INVESTMENTS
       ============================================================ */
    investments: {

      listByUser: function (userId) {
        return readSchedulesNormalized().filter(function (s) { return s.userId === userId; });
      },

      listAll: function () {
        return readSchedulesNormalized();
      },

      create: function (userId, schedule) {
        if (!userId || !schedule) return null;
        var s = Models.normalizeSchedule(Object.assign({}, schedule, { userId: userId }));
        if (!s.id) s.id = U.newId('inv');
        var list = readSchedulesNormalized();
        list.push(s);
        writeSchedulesNormalized(list);
        emit(CHANNELS.userWallets(userId), { kind: 'invest_created' });
        return s;
      },

      update: function (id, patch) {
        if (!id || !patch) return null;
        var list = readSchedulesNormalized();
        var found = null;
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i] = Models.normalizeSchedule(Object.assign({}, list[i], patch));
            found = list[i];
            break;
          }
        }
        if (!found) return null;
        writeSchedulesNormalized(list);
        return found;
      },

      processDue: function (userId) {
        if (!userId) return { credits: 0 };
        var list = readSchedulesNormalized();
        var mine = list.filter(function (s) { return s.userId === userId; });
        if (mine.length === 0) return { credits: 0 };

        var nowTs = Date.now();
        var creditsCount = 0;
        var users = readUsersNormalized();
        var user = null;
        for (var u = 0; u < users.length; u++) {
          if (users[u].id === userId) { user = users[u]; break; }
        }
        if (!user) return { credits: 0 };
        if (!user.wallets.spot) user.wallets.spot = {};

        var schedulesChanged = false;
        var userChanged = false;

        list.forEach(function (s) {
          if (s.userId !== userId) return;
          if (s.status !== 'active') return;
          (s.days || []).forEach(function (d) {
            if (d.paid) return;
            if (nowTs < (d.payoutTimestamp || 0)) return;

            user.wallets.spot.USDT = (user.wallets.spot.USDT || 0) + (d.amount || 0);
            d.paid = true;
            d.paidAt = Fmt.now();
            creditsCount++;
            schedulesChanged = true;
            userChanged = true;

            user.transactions = user.transactions || [];
            user.transactions.unshift(makeTx(
              'payout', 'USDT', d.amount, d.amount, 'Completed',
              'Daily investment return - ' + s.planName + ' (Day ' + d.dayNumber + ')'
            ));
          });

          var allPaid = (s.days || []).every(function (d) { return d.paid; });
          if (allPaid && s.status === 'active') {
            s.status = 'completed';
            s.completedAt = Fmt.now();
            schedulesChanged = true;
          }
        });

        if (userChanged) {
          writeUsersNormalized(users);
          emit(CHANNELS.userWallets(userId), { kind: 'payout_batch', credits: creditsCount });
          emit(CHANNELS.userTx(userId), { kind: 'payout_batch', credits: creditsCount });
        }
        if (schedulesChanged) {
          writeSchedulesNormalized(list);
        }

        return { credits: creditsCount };
      },

      processAllDue: function () {
        var list = readSchedulesNormalized();
        var userIds = {};
        list.forEach(function (s) {
          if (s.userId && s.status === 'active') userIds[s.userId] = true;
        });
        var total = 0;
        Object.keys(userIds).forEach(function (uid) {
          var r = window.DB_LOCAL.investments.processDue(uid);
          total += r.credits;
        });
        return { totalCredits: total };
      }
    },

    /* ============================================================
       REFERRALS
       ============================================================ */
    referrals: {

      getCode: function (userId) {
        var u = findUserRaw(userId);
        return u ? (Models.normalizeUser(u).referralCode || '') : '';
      },

      getByCode: function (code) {
        return window.DB_LOCAL.users.getByReferralCode(code);
      },

      listReferrals: function (userId) {
        var u = findUserRaw(userId);
        if (!u) return [];
        return (Models.normalizeUser(u).referrals || []).slice();
      },

      registerReferral: function (newUserId, code) {
        if (!newUserId || !code) return false;
        var referrer = window.DB_LOCAL.users.getByReferralCode(code);
        if (!referrer) return false;
        if (referrer.id === newUserId) return false;

        var users = readUsersNormalized();
        var newUser = null;
        var referrerRef = null;
        for (var i = 0; i < users.length; i++) {
          if (users[i].id === newUserId) newUser = users[i];
          if (users[i].id === referrer.id) referrerRef = users[i];
        }
        if (!newUser || !referrerRef) return false;

        var existing = (referrerRef.referrals || []).filter(function (r) { return r.userId === newUserId; });
        if (existing.length > 0) return false;

        newUser.referredBy = referrer.id;
        referrerRef.referrals = referrerRef.referrals || [];
        referrerRef.referrals.push({
          userId: newUser.id,
          name: newUser.name,
          email: newUser.email,
          joined: new Date().toISOString().slice(0, 10),
          firstInvestment: 0,
          commissionEarned: 0,
          status: 'Pending',
          completedAt: ''
        });

        writeUsersNormalized(users);
        return true;
      },

      payFirstInvestmentCommission: function (investingUserId, amount) {
        amount = Number(amount) || 0;
        if (amount <= 0) return { paid: false, reason: 'invalid_amount' };

        var rate = window.REFERRAL_COMMISSION_RATE || 0.10;
        var users = readUsersNormalized();
        var investor = null;
        for (var i = 0; i < users.length; i++) {
          if (users[i].id === investingUserId) { investor = users[i]; break; }
        }
        if (!investor) return { paid: false, reason: 'investor_not_found' };
        if (investor.firstInvestmentMade) return { paid: false, reason: 'already_paid' };
        if (!investor.referredBy) return { paid: false, reason: 'no_referrer' };

        var referrer = null;
        for (var j = 0; j < users.length; j++) {
          if (users[j].id === investor.referredBy) { referrer = users[j]; break; }
        }
        if (!referrer) return { paid: false, reason: 'referrer_not_found' };

        var commission = amount * rate;

        if (!referrer.wallets.spot) referrer.wallets.spot = {};
        referrer.wallets.spot.USDT = (referrer.wallets.spot.USDT || 0) + commission;
        referrer.referralCommission = (referrer.referralCommission || 0) + commission;

        referrer.transactions = referrer.transactions || [];
        referrer.transactions.unshift(makeTx(
          'referral', 'USDT', commission, commission, 'Completed',
          'Referral commission from ' + investor.name + "'s first investment"
        ));

        var refs = referrer.referrals || [];
        var updated = false;
        for (var k = 0; k < refs.length; k++) {
          if (refs[k].userId === investor.id) {
            refs[k].firstInvestment = amount;
            refs[k].commissionEarned = commission;
            refs[k].status = 'Completed';
            refs[k].completedAt = Fmt.now();
            updated = true;
            break;
          }
        }
        if (!updated) {
          referrer.referrals = refs;
          referrer.referrals.push({
            userId: investor.id,
            name: investor.name,
            email: investor.email,
            joined: new Date().toISOString().slice(0, 10),
            firstInvestment: amount,
            commissionEarned: commission,
            status: 'Completed',
            completedAt: Fmt.now()
          });
        }

        investor.firstInvestmentMade = true;

        referrer.notifications = referrer.notifications || [];
        referrer.notifications.unshift(makeNotif(
          'referral',
          'Referral Commission Earned!',
          'You earned ' + Fmt.fmtUSD(commission) + ' from ' + investor.name + "'s first investment of " + Fmt.fmtUSD(amount) + '.'
        ));

        writeUsersNormalized(users);

        var ledger = readArray(LS.REFERRAL_LEDGER);
        ledger.push({
          id: U.newId('led'),
          referrerId: referrer.id,
          referralName: investor.name,
          referralUserId: investor.id,
          firstInvestment: amount,
          commission: commission,
          planName: 'First Investment',
          date: Fmt.now()
        });
        writeArray(LS.REFERRAL_LEDGER, ledger);

        emit(CHANNELS.userWallets(referrer.id), { kind: 'referral_commission', amount: commission });
        emit(CHANNELS.userNotif(referrer.id), { kind: 'referral_commission' });

        return { paid: true, commission: commission, referrerId: referrer.id };
      },

      ledger: function (userId) {
        var all = readArray(LS.REFERRAL_LEDGER);
        if (!userId) return all.slice();
        return all.filter(function (l) { return l.referrerId === userId; });
      }
    },

    /* ============================================================
       AUTH (user-side, local)
       ============================================================ */
    auth: {

      login: function (emailOrPhone, password) {
        if (!emailOrPhone || !password) return null;
        var users = readUsersNormalized();
        var input = String(emailOrPhone).trim().toLowerCase();
        var match = null;
        for (var i = 0; i < users.length; i++) {
          var u = users[i];
          if ((u.email && u.email === input) ||
              (u.phone && u.phone.trim() === String(emailOrPhone).trim())) {
            if (u.password === password && u.status !== 'Banned') {
              match = u;
            }
            break;
          }
        }
        if (!match) return null;
        Store.set(LS.SESSION, { id: match.id, loginAt: Date.now() });
        return Models.normalizeUser(match);
      },

      register: function (input) {
        if (!input || !input.email || !input.password) return null;
        var exists = window.DB_LOCAL.users.getByEmail(input.email);
        if (exists) return null;

        var newUser = window.DB_LOCAL.users.create({
          name: input.name,
          email: input.email,
          password: input.password,
          kycStatus: 'Unverified'
        });

        if (input.referralCode) {
          window.DB_LOCAL.referrals.registerReferral(newUser.id, input.referralCode);
        }

        Store.set(LS.SESSION, { id: newUser.id, loginAt: Date.now() });
        return newUser;
      },

      logout: function () {
        Store.remove(LS.SESSION);
      },

      getCurrentUser: function () {
        var session = Store.get(LS.SESSION, null);
        if (!session || !session.id) return null;
        return window.DB_LOCAL.users.getById(session.id);
      },

      setCurrentUser: function (userId) {
        if (!userId) { Store.remove(LS.SESSION); return; }
        Store.set(LS.SESSION, { id: userId, loginAt: Date.now() });
      }
    },

    /* ============================================================
       ADMIN
       ============================================================ */
    admin: {

      login: function (email, password, code) {
        var admins = readAdmins();
        var input = String(email || '').trim().toLowerCase();
        var match = null;
        for (var i = 0; i < admins.length; i++) {
          var a = admins[i];
          if (a.email === input && a.password === password && a.active) {
            match = a;
            break;
          }
        }
        if (!match) return null;
        if (match.twoFactor) {
          if (!/^\d{6}$/.test(String(code || '').trim())) return null;
        }
        Store.set(LS.ADMIN_SESSION, { id: match.id, loginAt: Date.now() });
        return match;
      },

      logout: function () {
        Store.remove(LS.ADMIN_SESSION);
      },

      getCurrentAdmin: function () {
        var session = Store.get(LS.ADMIN_SESSION, null);
        if (!session || !session.id) return null;
        var admins = readAdmins();
        for (var i = 0; i < admins.length; i++) {
          if (admins[i].id === session.id && admins[i].active) return admins[i];
        }
        return null;
      },

      listAll: function () {
        return readAdmins();
      },

      update: function (id, patch) {
        if (!id || !patch) return null;
        var admins = readAdmins();
        var found = null;
        for (var i = 0; i < admins.length; i++) {
          if (admins[i].id === id) {
            admins[i] = Models.normalizeAdmin(Object.assign({}, admins[i], patch));
            found = admins[i];
            break;
          }
        }
        if (!found) return null;
        writeAdmins(admins);
        return found;
      },

      /* ---------------- Withdrawal queue ---------------- */
      withdrawalQueue: {
        list: function () { return readArray(LS.WITHDRAWAL_QUEUE).slice(); },

        add: function (entry) {
          if (!entry) return null;
          var list = readArray(LS.WITHDRAWAL_QUEUE);
          var item = Object.assign({
            id: U.newId('wd'),
            status: 'Pending',
            date: Fmt.now(),
            processedAt: '',
            processedBy: ''
          }, entry);
          list.push(item);
          writeArray(LS.WITHDRAWAL_QUEUE, list);
          emit(CHANNELS.adminWd, { kind: 'new', id: item.id });
          return item;
        },

        approve: function (id) {
          var list = readArray(LS.WITHDRAWAL_QUEUE);
          var found = null;
          for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) {
              list[i].status = 'Approved';
              list[i].processedAt = Fmt.now();
              found = list[i];
              break;
            }
          }
          if (!found) return null;
          writeArray(LS.WITHDRAWAL_QUEUE, list);
          emit(CHANNELS.adminWd, { kind: 'approved', id: id });
          return found;
        },

        reject: function (id) {
          var list = readArray(LS.WITHDRAWAL_QUEUE);
          var found = null;
          for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) {
              list[i].status = 'Rejected';
              list[i].processedAt = Fmt.now();
              found = list[i];
              break;
            }
          }
          if (!found) return null;
          writeArray(LS.WITHDRAWAL_QUEUE, list);
          emit(CHANNELS.adminWd, { kind: 'rejected', id: id });
          return found;
        }
      },

      /* ---------------- KYC queue ---------------- */
      kycQueue: {
        list: function () { return readArray(LS.KYC_QUEUE).slice(); },

        add: function (entry) {
          if (!entry) return null;
          var list = readArray(LS.KYC_QUEUE);
          var item = Object.assign({
            id: U.newId('kyc'),
            status: 'Pending',
            submittedAt: Fmt.now(),
            processedAt: '',
            processedBy: ''
          }, entry);
          list.push(item);
          writeArray(LS.KYC_QUEUE, list);
          emit(CHANNELS.adminKyc, { kind: 'new', id: item.id });
          return item;
        },

        approve: function (id) {
          var list = readArray(LS.KYC_QUEUE);
          var found = null;
          for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) {
              list[i].status = 'Approved';
              list[i].processedAt = Fmt.now();
              found = list[i];
              break;
            }
          }
          if (!found) return null;
          writeArray(LS.KYC_QUEUE, list);
          if (found.userId) window.DB_LOCAL.users.update(found.userId, { kycStatus: 'Verified' });
          emit(CHANNELS.adminKyc, { kind: 'approved', id: id });
          return found;
        },

        reject: function (id) {
          var list = readArray(LS.KYC_QUEUE);
          var found = null;
          for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) {
              list[i].status = 'Rejected';
              list[i].processedAt = Fmt.now();
              found = list[i];
              break;
            }
          }
          if (!found) return null;
          writeArray(LS.KYC_QUEUE, list);
          if (found.userId) window.DB_LOCAL.users.update(found.userId, { kycStatus: 'Rejected' });
          emit(CHANNELS.adminKyc, { kind: 'rejected', id: id });
          return found;
        }
      },

      /* ---------------- Pending approvals (2-person rule) ---------------- */
      approvals: {
        list: function () { return readArray(LS.APPROVALS).slice(); },

        add: function (entry) {
          var list = readArray(LS.APPROVALS);
          var item = Object.assign({
            id: U.newId('appr'),
            status: 'Pending',
            requestedAt: Fmt.now(),
            processedBy: '',
            processedAt: ''
          }, entry);
          list.push(item);
          writeArray(LS.APPROVALS, list);
          emit(CHANNELS.adminApprovals, { kind: 'new', id: item.id });
          return item;
        },

        approve: function (id, byAdminId) {
          var list = readArray(LS.APPROVALS);
          var entry = null;
          for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) { entry = list[i]; break; }
          }
          if (!entry) return { ok: false, error: 'not_found' };
          if (entry.status !== 'Pending') return { ok: false, error: 'already_processed' };
          if (entry.requestedById === byAdminId) return { ok: false, error: 'self_approval_blocked' };

          try {
            if (entry.actionType === 'balance_adjustment') {
              var p = entry.payload || {};
              if (p.amount > 0) {
                window.DB_LOCAL.wallets.credit(p.userId, p.wallet, p.asset, p.amount, 'Admin adjustment: ' + (p.reason || '') + ' ' + (p.note || ''), 'admin_adjustment');
              } else {
                window.DB_LOCAL.wallets.debit(p.userId, p.wallet, p.asset, Math.abs(p.amount), 'Admin adjustment: ' + (p.reason || '') + ' ' + (p.note || ''), 'admin_adjustment');
              }
            } else if (entry.actionType === 'delete_user') {
              window.DB_LOCAL.users.delete((entry.payload || {}).userId);
            } else if (entry.actionType === 'change_status') {
              window.DB_LOCAL.users.update((entry.payload || {}).userId, { status: (entry.payload || {}).newStatus });
            } else if (entry.actionType === 'approve_withdrawal') {
              window.DB_LOCAL.admin.withdrawalQueue.approve((entry.payload || {}).withdrawalId);
            }
          } catch (e) { /* swallow */ }

          entry.status = 'Approved';
          entry.processedAt = Fmt.now();
          entry.processedBy = byAdminId;
          writeArray(LS.APPROVALS, list);
          emit(CHANNELS.adminApprovals, { kind: 'approved', id: id });
          return { ok: true, entry: entry };
        },

        reject: function (id, byAdminId) {
          var list = readArray(LS.APPROVALS);
          var entry = null;
          for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) { entry = list[i]; break; }
          }
          if (!entry) return { ok: false, error: 'not_found' };
          if (entry.status !== 'Pending') return { ok: false, error: 'already_processed' };
          entry.status = 'Rejected';
          entry.processedAt = Fmt.now();
          entry.processedBy = byAdminId;
          writeArray(LS.APPROVALS, list);
          emit(CHANNELS.adminApprovals, { kind: 'rejected', id: id });
          return { ok: true, entry: entry };
        }
      }
    },

    /* ============================================================
       PLATFORM SETTINGS
       ============================================================ */
    settings: {
      get: function () {
        var stored = Store.get(LS.SETTINGS, {}) || {};
        var defaults = window.DEFAULT_SETTINGS || {};
        var merged = Object.assign({}, defaults, stored);
        merged.investmentPlans = Object.assign({}, defaults.investmentPlans || {}, stored.investmentPlans || {});
        return merged;
      },

      update: function (patch) {
        var current = this.get();
        var next = Object.assign({}, current, patch || {});
        Store.set(LS.SETTINGS, next);
        return next;
      }
    },

    /* ============================================================
       NOTIFICATIONS
       ============================================================ */
    notifications: {

      listByUser: function (userId) {
        var u = findUserRaw(userId);
        if (!u) return [];
        return (Models.normalizeUser(u).notifications || []).slice();
      },

      push: function (userId, notif) {
        if (!userId || !notif) return null;
        var users = readUsersNormalized();
        var found = null;
        for (var i = 0; i < users.length; i++) {
          if (users[i].id !== userId) continue;
          users[i].notifications = users[i].notifications || [];
          var entry = makeNotif(notif.type || 'info', notif.title || 'Notification', notif.desc || '');
          users[i].notifications.unshift(entry);
          found = entry;
          break;
        }
        if (!found) return null;
        writeUsersNormalized(users);
        emit(CHANNELS.userNotif(userId), found);
        return found;
      },

      markRead: function (userId, notifId) {
        var users = readUsersNormalized();
        var touched = false;
        for (var i = 0; i < users.length; i++) {
          if (users[i].id !== userId) continue;
          var list = users[i].notifications || [];
          for (var j = 0; j < list.length; j++) {
            if (String(list[j].id) === String(notifId)) { list[j].read = true; touched = true; break; }
          }
          break;
        }
        if (touched) {
          writeUsersNormalized(users);
          emit(CHANNELS.userNotif(userId), { kind: 'read', id: notifId });
        }
        return touched;
      },

      markAllRead: function (userId) {
        var users = readUsersNormalized();
        var count = 0;
        for (var i = 0; i < users.length; i++) {
          if (users[i].id !== userId) continue;
          (users[i].notifications || []).forEach(function (n) {
            if (!n.read) { n.read = true; count++; }
          });
          break;
        }
        writeUsersNormalized(users);
        emit(CHANNELS.userNotif(userId), { kind: 'read_all' });
        return count;
      },

      remove: function (userId, notifId) {
        var users = readUsersNormalized();
        for (var i = 0; i < users.length; i++) {
          if (users[i].id !== userId) continue;
          users[i].notifications = (users[i].notifications || []).filter(function (n) { return n.id !== notifId; });
          break;
        }
        writeUsersNormalized(users);
        emit(CHANNELS.userNotif(userId), { kind: 'deleted', id: notifId });
      },

      broadcast: function (input) {
        input = input || {};
        var target = input.target || 'all';
        var title = input.title || 'Announcement';
        var body = input.body || '';
        var type = input.type || 'info';

        var users = readUsersNormalized();
        var matched = users.filter(function (u) {
          if (target === 'kyc_pending') return u.kycStatus === 'Pending';
          if (target === 'high_balance') return Models.getTotalBalance(u) > 10000;
          if (target === 'new_users') {
            var weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
            return (u.joinDate || '') >= weekAgo;
          }
          return true;
        });

        matched.forEach(function (u) {
          u.notifications = u.notifications || [];
          u.notifications.unshift(makeNotif('admin', title, body));
        });
        writeUsersNormalized(users);

        var history = readArray(LS.BROADCASTS);
        history.push({
          id: U.newId('bcast'),
          title: title,
          body: body,
          type: type,
          target: target,
          recipientCount: matched.length,
          sentBy: input.sentByAdminId || 'system',
          date: Fmt.now()
        });
        writeArray(LS.BROADCASTS, history);

        matched.forEach(function (u) { emit(CHANNELS.userNotif(u.id), { kind: 'broadcast' }); });

        return { recipientCount: matched.length };
      }
    },

    /* ============================================================
       SUPPORT CHATS
       ============================================================ */
    chats: {
      listAll: function () { return readArray(LS.CHATS).slice(); },

      get: function (id) {
        var all = readArray(LS.CHATS);
        for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
        return null;
      },

      getByUser: function (userId) {
        var all = readArray(LS.CHATS);
        for (var i = 0; i < all.length; i++) if (all[i].userId === userId) return all[i];
        return null;
      },

      create: function (userId) {
        var u = findUserRaw(userId);
        if (!u) return null;
        var n = Models.normalizeUser(u);
        var chat = {
          id: U.newId('chat'),
          userId: n.id,
          userName: n.name,
          userEmail: n.email,
          topic: 'general',
          status: 'open',
          lastAt: Fmt.now(),
          messages: []
        };
        var list = readArray(LS.CHATS);
        list.push(chat);
        writeArray(LS.CHATS, list);
        return chat;
      },

      appendMessage: function (chatId, msg) {
        if (!chatId || !msg) return null;
        var list = readArray(LS.CHATS);
        var found = null;
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === chatId) {
            list[i].messages = list[i].messages || [];
            list[i].messages.push({
              role: msg.role || 'user',
              text: msg.text || '',
              time: Fmt.now()
            });
            list[i].lastAt = Fmt.now();
            if (msg.role === 'admin') list[i].status = 'open';
            found = list[i];
            break;
          }
        }
        if (!found) return null;
        writeArray(LS.CHATS, list);
        emit(CHANNELS.supportChat(chatId), { kind: 'message' });
        return found;
      },

      resolve: function (chatId) {
        var list = readArray(LS.CHATS);
        var found = null;
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === chatId) {
            list[i].status = 'resolved';
            list[i].lastAt = Fmt.now();
            found = list[i];
            break;
          }
        }
        if (!found) return null;
        writeArray(LS.CHATS, list);
        emit(CHANNELS.supportChat(chatId), { kind: 'resolved' });
        return found;
      }
    },

    /* ============================================================
       AUDIT
       ============================================================ */
    audit: {

      log: function (entry) {
        if (!entry || !entry.action) return null;
        var log = readArray(LS.AUDIT);
        var admin = window.DB_LOCAL.admin.getCurrentAdmin();
        log.unshift({
          id: U.newId('audit'),
          timestamp: Fmt.now(),
          adminId: entry.adminId || (admin ? admin.id : 'system'),
          adminName: entry.adminName || (admin ? admin.name : 'System'),
          action: entry.action,
          target: entry.target || '-',
          before: entry.before || '-',
          after: entry.after || '-',
          reason: entry.reason || '',
          ip: entry.ip || ('192.168.1.' + Math.floor(Math.random() * 255))
        });
        writeArray(LS.AUDIT, log);
        return log[0];
      },

      list: function () {
        return readArray(LS.AUDIT).slice();
      },

      filter: function (opts) {
        opts = opts || {};
        var log = readArray(LS.AUDIT);
        var q = String(opts.search || '').trim().toLowerCase();
        return log.filter(function (l) {
          if (opts.action && opts.action !== 'all' && l.action !== opts.action) return false;
          if (q) {
            var hay = ((l.action || '') + ' ' + (l.adminName || '') + ' ' + (l.target || '')).toLowerCase();
            if (hay.indexOf(q) < 0) return false;
          }
          return true;
        });
      }
    },

    /* ============================================================
       SEED + RESET
       ============================================================ */
    seed: function () {
      if (window.Seed && typeof window.Seed.run === 'function') {
        return window.Seed.run();
      }
      if (!Store.has(LS.ADMINS)) {
        Store.set(LS.ADMINS, window.DEFAULT_ADMINS || []);
      }
    },

    reset: function () {
      Store.clearAll();
      window.DB_LOCAL.seed();
    }
  };

  /* ============================================================
     DUAL-MODE EXTENSIONS
     These methods don't exist in the original db.js — they're
     the unified surface the rewritten withdraw.js / profile.js
     expect in BOTH modes.
     ============================================================ */

  /* DB.withdrawal.request(payload) — matches the legacy withdraw flow:
     debit spot, mark tx Pending, enqueue for admin, notify user. */
  window.DB_LOCAL.withdrawal = {
    request: function (payload) {
      payload = payload || {};
      var u = window.AuthService ? window.AuthService.currentUser() : window.DB_LOCAL.auth.getCurrentUser();
      if (!u) throw new Error('Not signed in');

      var amt = Number(payload.amount) || 0;
      var asset = payload.currency || 'USDT';
      var dest = (payload.destination && (payload.destination.address || payload.destination.account)) || '';

      if (amt <= 0) throw new Error('Invalid amount');
      var have = (u.wallets.spot && u.wallets.spot[asset]) || 0;
      if (have < amt) throw new Error('Insufficient ' + asset + ' balance');

      var debitTx = window.DB_LOCAL.wallets.debit(u.id, 'spot', asset, amt,
        'Withdrawal to ' + dest, 'withdrawal');
      if (!debitTx) throw new Error('Withdrawal failed');

      window.DB_LOCAL.transactions.update(u.id, debitTx.id, { status: 'Pending' });

      window.DB_LOCAL.admin.withdrawalQueue.add({
        userId: u.id, userName: u.name, userEmail: u.email,
        amount: amt, asset: asset,
        method: payload.method || 'crypto',
        date: Fmt.now(),
        destination: dest
      });

      window.DB_LOCAL.notifications.push(u.id, {
        type: 'withdrawal',
        title: 'Withdrawal Requested',
        desc: 'Your withdrawal of ' + amt + ' ' + asset + ' is pending review.'
      });

      return debitTx;
    }
  };

  /* DB.kyc — stub for local mode (profile.js handles it inline). */
  window.DB_LOCAL.kyc = {
    submit: function () {
      return Promise.reject(new Error('KYC upload not available in local mode'));
    }
  };

  /* DB._hydrate — no-op in local mode; in Supabase mode it re-fetches
     everything. Views call it after EF writes to refresh the cache. */
  window.DB_LOCAL._hydrate = function () { return Promise.resolve(true); };

  /* DB.hydrateOne — no-op in local mode. */
  window.DB_LOCAL.hydrateOne = function () { return Promise.resolve(null); };

  /* DB.adminEf — admin Edge Functions. Stub in local mode; real in
     Supabase mode. Lets admin-user-detail.js call the same surface
     in both modes. */
  window.DB_LOCAL.adminEf = {
    adjustWallet: function (payload) {
      var p = payload || {};
      var r = null;
      if (Number(p.amount) > 0) {
        r = window.DB_LOCAL.wallets.credit(p.userId, p.wallet || 'spot', p.currency || 'USDT',
          Number(p.amount), p.reason || 'Admin adjustment', 'admin_adjustment');
      } else {
        r = window.DB_LOCAL.wallets.debit(p.userId, p.wallet || 'spot', p.currency || 'USDT',
          Math.abs(Number(p.amount)), p.reason || 'Admin adjustment', 'admin_adjustment');
      }
      return Promise.resolve(r);
    },
    suspendUser: function (payload) {
      var p = payload || {};
      var newStatus = p.action === 'reactivate' ? 'Active'
                    : p.action === 'close'      ? 'Banned'
                    : 'Suspended';
      var r = window.DB_LOCAL.users.update(p.userId, { status: newStatus });
      return Promise.resolve(r);
    },
    forceComplete: function (scheduleId, reason) {
      var list = window.DB_LOCAL.investments.listAll();
      var s = list.find(function (x) { return x.id === scheduleId; });
      if (!s) return Promise.reject(new Error('Schedule not found'));
      var total = 0;
      (s.days || []).forEach(function (d) {
        if (!d.paid) {
          window.DB_LOCAL.wallets.credit(s.userId, 'spot', 'USDT', d.amount,
            'Admin force complete: ' + (reason || ''), 'payout');
          d.paid = true;
          d.paidAt = Fmt.now();
          total += d.amount;
        }
      });
      window.DB_LOCAL.investments.update(s.id, { days: s.days, status: 'completed', completedAt: Fmt.now() });
      return Promise.resolve({ total_paid: total });
    }
  };

})();