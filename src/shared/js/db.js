/* ============================================================
   DB DISPATCHER — chooses the active backend
   ------------------------------------------------------------
   Load order (critical):
     1. db-local.js     → sets window.DB_LOCAL
     2. db-supabase.js  → sets window.DB_SUPABASE (only when MODE=supabase)
     3. db.js (this)    → sets window.DB to whichever is available

   Every view calls DB.* — never DB_LOCAL or DB_SUPABASE directly.
   ============================================================ */

(function () {
  'use strict';

  if (!window.APP_CONFIG) {
    console.error('[db] config.js missing — falling back to DB_LOCAL');
    window.DB = window.DB_LOCAL || {};
    return;
  }

  if (window.APP_CONFIG.MODE === 'supabase') {
    if (!window.DB_SUPABASE) {
      console.error('[db] MODE=supabase but DB_SUPABASE is not loaded.');
      console.error('[db] Check that db-supabase.js is included BEFORE db.js in the HTML.');
      window.DB = window.DB_LOCAL || {};
      return;
    }
    window.DB = window.DB_SUPABASE;
    if (window.location.search.indexOf('debug=1') >= 0) {
      console.info('[db] Using SUPABASE backend');
    }
  } else {
    if (!window.DB_LOCAL) {
      console.error('[db] MODE=local but DB_LOCAL is not loaded.');
      window.DB = {};
      return;
    }
    window.DB = window.DB_LOCAL;
    if (window.location.search.indexOf('debug=1') >= 0) {
      console.info('[db] Using LOCAL backend');
    }
  }
})();