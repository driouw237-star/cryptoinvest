/* ============================================================
   SEED — idempotent demo data bootstrap
   ------------------------------------------------------------
   window.Seed.run() is called on every app boot (both user and
   admin). It seeds IF AND ONLY IF a particular key is missing.
   Running it repeatedly is safe — it will not duplicate data.

   What gets seeded (when missing):
   - LS.ADMINS:      3 default admin accounts
   - LS.SETTINGS:    DEFAULT_SETTINGS (platform config)
   - LS.USERS:       1 demo user "Adam Harris" (via Models.defaultUser)
   - LS.CHATS:       2 sample support chats
   - LS.INVEST_SCHEDULES: empty array (so list reads don't fail)
   - LS.REFERRAL_LEDGER:  empty array
   - LS.WITHDRAWAL_QUEUE: empty array
   - LS.KYC_QUEUE:        empty array
   - LS.APPROVALS:        empty array
   - LS.TAGS:             empty object
   - LS.PRESETS:          3 default filter presets
   - LS.COIN_CONFIG:      empty object
   - LS.AUDIT:            empty array
   - LS.TICKETS:          empty array
   - LS.BROADCASTS:       empty array

   Idempotency strategy:
   - For each key, check Store.has(key). If true, skip seeding that key.
   - Array/object "containers" are seeded only when missing entirely;
     an empty-but-present container counts as "already seeded" so the
     user can intentionally empty a list without it being re-filled.

   The ONLY key that seeds a non-empty list with business data is
   LS.USERS (1 demo user) and LS.CHATS (2 chats).

   Exposes: window.Seed
   ============================================================ */

(function () {
  'use strict';

  var Store  = window.Store;
  var LS     = window.LS;
  var Models = window.Models;
  var Fmt    = window.Fmt;
  var U      = window.Utils;

  /* ---------------- helpers ---------------- */

  function seedIfMissing(key, valueFn) {
    if (Store.has(key)) return false;
    try {
      var v = (typeof valueFn === 'function') ? valueFn() : valueFn;
      Store.set(key, v);
      return true;
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[Seed] Failed to seed key "' + key + '":', e);
      }
      return false;
    }
  }

  /* ---------------- individual seeders ---------------- */

  function seedAdmins() {
    return seedIfMissing(LS.ADMINS, function () {
      return (window.DEFAULT_ADMINS || []).map(function (a) {
        return Models.normalizeAdmin(a);
      });
    });
  }

  function seedSettings() {
    return seedIfMissing(LS.SETTINGS, function () {
      /* Store a deep clone so later writes don't mutate DEFAULT_SETTINGS. */
      return U.clone(window.DEFAULT_SETTINGS || {});
    });
  }

  function seedUsers() {
    return seedIfMissing(LS.USERS, function () {
      return [Models.defaultUser()];
    });
  }

  function seedChats() {
    return seedIfMissing(LS.CHATS, function () {
      var users = Store.get(LS.USERS, []);
      if (!Array.isArray(users) || users.length === 0) return [];

      /* Chat 1: demo user, deposit topic. */
      var chat1 = {
        id: U.newId('chat'),
        userId: users[0].id,
        userName: users[0].name || 'Demo User',
        userEmail: users[0].email || '',
        topic: 'deposit',
        status: 'open',
        lastAt: Fmt.now(),
        messages: [
          {
            role: 'user',
            text: 'Hi, I deposited $500 via bank transfer 3 hours ago but my balance is still zero. Can you help?',
            time: Fmt.now()
          },
          {
            role: 'bot',
            text: 'Hello! Thanks for reaching out. Bank transfers can take 1-3 business days to process. If it\u2019s been longer than 3 days, please contact support with your transfer reference.',
            time: Fmt.now()
          }
        ]
      };

      /* Chat 2 (only if more than one user exists — usually only in
         multi-account test setups). Otherwise, seed a second chat
         between the same user and support about "account". */
      var chat2 = {
        id: U.newId('chat'),
        userId: users[0].id,
        userName: users[0].name || 'Demo User',
        userEmail: users[0].email || '',
        topic: 'account',
        status: 'open',
        lastAt: Fmt.now(),
        messages: [
          {
            role: 'user',
            text: 'I need to change my email address. How do I do this?',
            time: Fmt.now()
          }
        ]
      };

      return [chat1, chat2];
    });
  }

  function seedInvestSchedules() {
    return seedIfMissing(LS.INVEST_SCHEDULES, []);
  }

  function seedReferralLedger() {
    return seedIfMissing(LS.REFERRAL_LEDGER, []);
  }

  function seedWithdrawalQueue() {
    return seedIfMissing(LS.WITHDRAWAL_QUEUE, []);
  }

  function seedKycQueue() {
    return seedIfMissing(LS.KYC_QUEUE, []);
  }

  function seedApprovals() {
    return seedIfMissing(LS.APPROVALS, []);
  }

  function seedTags() {
    return seedIfMissing(LS.TAGS, {});
  }

  function seedPresets() {
    return seedIfMissing(LS.PRESETS, function () {
      return [
        { id: 'preset_kyc7',   name: 'Pending KYC >7 days', filters: { kycFilter: 'Pending', olderThan: 7 } },
        { id: 'preset_highbal',name: 'Balance > $10K',      filters: { minBalance: 10000 } },
        { id: 'preset_new7',   name: 'New users (7d)',      filters: { joinedWithin: 7 } }
      ];
    });
  }

  function seedCoinConfig() {
    return seedIfMissing(LS.COIN_CONFIG, {});
  }

  function seedAudit() {
    return seedIfMissing(LS.AUDIT, []);
  }

  function seedTickets() {
    return seedIfMissing(LS.TICKETS, []);
  }

  function seedBroadcasts() {
    return seedIfMissing(LS.BROADCASTS, []);
  }

  /* ---------------- public run ---------------- */

  /**
   * Seed the demo dataset. Idempotent — safe to call on every boot.
   * Runs in a fixed order because later seeds may depend on earlier ones
   * (e.g. chats depend on users).
   *
   * @returns {object} { seeded: string[], skipped: string[] } — for debugging
   */
  function run() {
    var seeded = [];
    var skipped = [];

    function step(name, fn) {
      try {
        if (fn()) seeded.push(name);
        else skipped.push(name);
      } catch (e) {
        if (typeof console !== 'undefined' && console.error) {
          console.error('[Seed.run] Step "' + name + '" failed:', e);
        }
      }
    }

    /* Order matters. */
    step('admins',           seedAdmins);
    step('settings',         seedSettings);
    step('users',            seedUsers);
    step('chats',            seedChats);
    step('investSchedules',  seedInvestSchedules);
    step('referralLedger',   seedReferralLedger);
    step('withdrawalQueue',  seedWithdrawalQueue);
    step('kycQueue',         seedKycQueue);
    step('approvals',        seedApprovals);
    step('tags',             seedTags);
    step('presets',          seedPresets);
    step('coinConfig',       seedCoinConfig);
    step('audit',            seedAudit);
    step('tickets',          seedTickets);
    step('broadcasts',       seedBroadcasts);

    if (typeof console !== 'undefined' && console.info) {
      console.info(
        '[Seed] Ready. ' +
        (seeded.length ? 'Seeded: ' + seeded.join(', ') + '. ' : '') +
        (skipped.length ? 'Skipped (already present): ' + skipped.length + '.' : '')
      );
    }

    return { seeded: seeded, skipped: skipped };
  }

  /**
   * Test helper — returns true if the demo user exists.
   */
  function isSeeded() {
    var users = Store.get(LS.USERS, null);
    if (!Array.isArray(users) || users.length === 0) return false;
    return users.some(function (u) { return u && u.email === 'demo@investr-tfxcrypto.com'; });
  }

  window.Seed = Object.freeze({
    run: run,
    isSeeded: isSeeded,
    /* Exposed so views (e.g. Reset Demo button) can re-trigger individual seeders
       individually if needed — rarely used. */
    seeders: Object.freeze({
      admins: seedAdmins,
      settings: seedSettings,
      users: seedUsers,
      chats: seedChats,
      presets: seedPresets
    })
  });

})();