/* ============================================================
   REALTIME SERVICE
   ------------------------------------------------------------
   Two responsibilities:

     1. Local in-memory pub/sub bus (both modes).
        Views call Realtime.subscribe(channel, cb) — the same
        API they always have.

     2. Supabase bridge (MODE=supabase only).
        Subscribes to postgres_changes on every table that
        matters and re-emits into the local bus on the
        SAME channel names.

   Result: view code that subscribes to CHANNELS.userWallets(id)
   receives an event whether the writer was:
     • a local mutation in db-local.js, or
     • a server-side write in Supabase observed via realtime.
   ============================================================ */

(function () {
  'use strict';

  /* ── Local bus ──────────────────────────────────────────── */
  var channels = new Map();
  var debug = false;

  function ensureSet(name) {
    if (!channels.has(name)) channels.set(name, new Set());
    return channels.get(name);
  }

  function emit(channel, payload) {
    if (!channel) return;
    if (debug && typeof console !== 'undefined') {
      console.log('[Realtime.emit]', channel, payload);
    }
    deliver(channel, payload);
    deliver('*', { channel: channel, payload: payload });
  }

  function deliver(channel, payload) {
    var subs = channels.get(channel);
    if (!subs || subs.size === 0) return;
    var list = Array.from(subs);
    for (var i = 0; i < list.length; i++) {
      try { list[i](payload); }
      catch (e) {
        if (typeof console !== 'undefined' && console.error) {
          console.error('[Realtime] subscriber threw on', channel, e);
        }
      }
    }
  }

  function subscribe(channel, cb) {
    if (!channel || typeof cb !== 'function') return function () {};
    var set = ensureSet(channel);
    set.add(cb);
    return function unsubscribe() {
      unsubscribeChannel(channel, cb);
    };
  }

  function unsubscribeChannel(channel, cb) {
    var set = channels.get(channel);
    if (!set) return;
    set.delete(cb);
    if (set.size === 0) channels.delete(channel);
  }

  function unsubscribeAll() { channels.clear(); }

  function stats() {
    var out = {};
    channels.forEach(function (set, name) { out[name] = set.size; });
    return out;
  }

  function once(channel, cb) {
    if (!channel || typeof cb !== 'function') return function () {};
    var unsub = null;
    unsub = subscribe(channel, function (payload) {
      if (typeof unsub === 'function') unsub();
      cb(payload);
    });
    return unsub;
  }

  function next(channel, timeoutMs) {
    return new Promise(function (resolve) {
      var done = false;
      var timer = null;
      var unsub = subscribe(channel, function (payload) {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        unsub();
        resolve({ payload: payload, timedOut: false });
      });
      if (timeoutMs && timeoutMs > 0) {
        timer = setTimeout(function () {
          if (done) return;
          done = true;
          unsub();
          resolve({ payload: null, timedOut: true });
        }, timeoutMs);
      }
    });
  }

  window.Realtime = {
    emit: emit,
    subscribe: subscribe,
    unsubscribe: unsubscribeChannel,
    unsubscribeAll: unsubscribeAll,
    once: once,
    next: next,
    stats: stats,
    setDebug: function (on) { debug = !!on; },
    get debug() { return debug; },
    set debug(v) { debug = !!v; }
  };

  /* ============================================================
     SUPABASE BRIDGE
     ============================================================ */
  if (window.APP_CONFIG.MODE !== 'supabase') return;
  if (!window.supabaseClient) return;

  var sb = window.supabaseClient;
  var CH = window.CHANNELS;

  /* Route a postgres_changes event through the local bus.
     The exact channel name matches what views already subscribe to. */
  function bridge(channelName, payload, extra) {
    emit(channelName, Object.assign({ kind: 'sync' }, extra || {}, { payload: payload }));
  }

  /* ── app.users ──────────────────────────────────────────── */
  sb.channel('rt-users')
    .on('postgres_changes',
      { event: '*', schema: 'app', table: 'users' },
      function (p) {
        var row = p.new || p.old;
        if (!row || !row.id) return;

        if (p.eventType === 'DELETE') {
          if (window.DB_SUPABASE && window.DB_SUPABASE._cache) {
            window.DB_SUPABASE._cache.users.delete(row.id);
          }
          bridge(CH.userWallets(row.id), p);
          return;
        }

        /* Refresh this user from DB (debounced — signup + profile writes
           fire in rapid succession, we don't need to re-fetch each time) */
        if (window.DB_SUPABASE && window.DB_SUPABASE.hydrateOne) {
          var timer = (window.__userHydrateTimers = window.__userHydrateTimers || {});
          clearTimeout(timer[row.id]);
          timer[row.id] = setTimeout(function () {
            delete timer[row.id];
            window.DB_SUPABASE.hydrateOne(row.id).then(function () {
              bridge(CH.userWallets(row.id), p);
              bridge(CH.userTx(row.id), p);
              bridge(CH.userNotif(row.id), p);
            }).catch(function (e) {
              console.warn('[realtime] hydrateOne failed', e);
            });
          }, 150);
        }
      })

    /* ── app.wallets ─────────────────────────────────────── */
    .on('postgres_changes',
      { event: '*', schema: 'app', table: 'wallets' },
      function (p) {
        var row = p.new || p.old;
        if (!row || !row.user_id) return;
        /* Lightweight: patch the cached balance directly */
        if (window.DB_SUPABASE && window.DB_SUPABASE._cache) {
          var u = window.DB_SUPABASE._cache.users.get(row.user_id);
          if (u && p.new) {
            if (!u.wallets[row.kind]) u.wallets[row.kind] = {};
            u.wallets[row.kind][row.currency] = Number(row.balance);
          }
        }
        bridge(CH.userWallets(row.user_id), p, { wallet: row.kind });
      })

    /* ── app.transactions ────────────────────────────────── */
    .on('postgres_changes',
      { event: 'INSERT', schema: 'app', table: 'transactions' },
      function (p) {
        var row = p.new;
        if (!row || !row.user_id) return;
        /* Trigger a targeted re-hydrate so the transaction list stays fresh */
        if (window.DB_SUPABASE && window.DB_SUPABASE.hydrateOne) {
          window.DB_SUPABASE.hydrateOne(row.user_id).then(function () {
            bridge(CH.userTx(row.user_id), p);
          }).catch(function () {});
        }
      })

    /* ── app.investment_schedules ────────────────────────── */
    .on('postgres_changes',
      { event: '*', schema: 'app', table: 'investment_schedules' },
      function (p) {
        var row = p.new || p.old;
        if (!row || !row.user_id) return;
        if (window.DB_SUPABASE && window.DB_SUPABASE._cache) {
          if (p.eventType === 'DELETE') {
            window.DB_SUPABASE._cache.schedules.delete(row.id);
          } else if (p.new) {
            /* Upsert into cache via legacy shape */
            var sched = (function () {
              try {
                return window.Models.normalizeSchedule({
                  id: p.new.id,
                  userId: p.new.user_id,
                  planId: p.new.plan_id,
                  planName: 'Active Plan',
                  principal: Number(p.new.principal),
                  roi: Number(p.new.roi_percent),
                  totalReturn: Number(p.new.principal) + Number(p.new.total_roi),
                  dailyAmount: 0,
                  startDate: p.new.started_at || '',
                  startTimestamp: p.new.started_at ? new Date(p.new.started_at).getTime() : Date.now(),
                  status: p.new.status,
                  days: (p.new.days || []).map(function (d) {
                    return {
                      dayNumber: d.day,
                      amount: Number(d.amount),
                      payoutTimestamp: 0,
                      dateLabel: '',
                      paid: !!d.paid,
                      paidAt: d.paid_at || null
                    };
                  })
                });
              } catch (e) { return null; }
            })();
            if (sched) window.DB_SUPABASE._cache.schedules.set(row.id, sched);
          }
        }
        bridge(CH.userWallets(row.user_id), p, { kind: 'schedule_sync' });
      })

    /* ── app.notifications ───────────────────────────────── */
    .on('postgres_changes',
      { event: '*', schema: 'app', table: 'notifications' },
      function (p) {
        var row = p.new || p.old;
        if (!row || !row.user_id) return;
        /* Debounced re-hydrate of the notification list */
        if (window.DB_SUPABASE && window.DB_SUPABASE.hydrateOne) {
          window.DB_SUPABASE.hydrateOne(row.user_id).catch(function () {});
        }
        bridge(CH.userNotif(row.user_id), p);
      })

    /* ── app.withdrawal_queue ────────────────────────────── */
    .on('postgres_changes',
      { event: '*', schema: 'app', table: 'withdrawal_queue' },
      function (p) {
        if (window.DB_SUPABASE && window.DB_SUPABASE._hydrate) {
          window.DB_SUPABASE._hydrate().catch(function () {});
        }
        bridge(CH.adminWd, p);
      })

    /* ── app.kyc_documents ───────────────────────────────── */
    .on('postgres_changes',
      { event: '*', schema: 'app', table: 'kyc_documents' },
      function (p) {
        if (window.DB_SUPABASE && window.DB_SUPABASE._hydrate) {
          window.DB_SUPABASE._hydrate().catch(function () {});
        }
        bridge(CH.adminKyc, p);
      })

    /* ── admin.pending_approvals ─────────────────────────── */
    .on('postgres_changes',
      { event: '*', schema: 'admin', table: 'pending_approvals' },
      function (p) {
        if (window.DB_SUPABASE && window.DB_SUPABASE._hydrate) {
          window.DB_SUPABASE._hydrate().catch(function () {});
        }
        bridge(CH.adminApprovals, p);
      })

    .subscribe(function (status, err) {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.warn('[realtime] channel error', status, err);
      }
    });

  if (window.location.search.indexOf('debug=1') >= 0) {
    console.info('[realtime] Supabase bridge subscribed');
  }
})();