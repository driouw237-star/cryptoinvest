/* ============================================================
   PAYOUT ENGINE
   ------------------------------------------------------------
   Every 5s, checks the current user's investment schedules
   for any day whose payoutTimestamp has passed and hasn't
   been paid yet. For each due day:
   - Credit the amount to the user's spot USDT wallet
   - Mark the day paid (with paidAt timestamp)
   - Append a 'payout' transaction
   - Fire realtime events so subscribed views refresh

   Idempotency:
   - The day.paid flag prevents double-crediting.
   - DB.investments.processDue() is safe to call repeatedly;
     it only credits unpaid days.

   Per-user vs all-users:
   - On user app boot, we check only the current logged-in user.
   - The admin app has its own cross-user sweep in admin-investments.js.

   In production, this is replaced by a Supabase Edge Function that
   runs on a cron (e.g. every hour) and calls the equivalent of
   processDue() across all users. See docs/MIGRATION.md.
   ============================================================ */

(function () {
  'use strict';

  var CHECK_MS = 5000;
  var interval = null;
  var started = false;

  function tick() {
    var user = AuthService.currentUser();
    if (!user) return;

    try {
      var result = DB.investments.processDue(user.id);
      if (result && result.credits > 0) {
        /* Notification */
        DB.notifications.push(user.id, {
          type: 'payout',
          title: 'Investment Payout Received',
          desc: result.credits + ' daily investment payout(s) credited to your wallet.'
        });

        /* Toast only when user is on a page where it makes sense.
           Avoid spamming when they're mid-typing in a form. */
        var current = Router.current();
        var quietViews = ['support', 'square', 'profile'];
        if (current && quietViews.indexOf(current.view) === -1) {
          Toast.success(result.credits + ' daily payout(s) credited!', 4000);
        }

        /* Realtime events already fire from within DB.investments.processDue,
           so subscribed views will refresh themselves. */
      }
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[PayoutEngine] tick failed:', e);
      }
    }
  }

  function start() {
    if (started) return;
    started = true;

    /* Initial check 1s after boot (gives Seed time to complete). */
    setTimeout(tick, 1000);

    interval = setInterval(tick, CHECK_MS);
  }

  function stop() {
    if (interval) {
      clearInterval(interval);
      interval = null;
    }
    started = false;
  }

  /** Force a payout sweep right now (used by tests / debug). */
  function runNow() {
    tick();
  }

  window.PayoutEngine = Object.freeze({
    start: start,
    stop: stop,
    runNow: runNow,
    isRunning: function () { return started; }
  });

})();