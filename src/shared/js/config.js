/* ============================================================
   RUNTIME CONFIG — single switch between local and Supabase
   ------------------------------------------------------------
   Load FIRST, before every other shared script.

   Current mode: SUPABASE
     • All reads/writes go to the Supabase project below
     • Auth uses Supabase Auth (GoTrue)
     • Requires: db-supabase.js, supabase-client.js, and
       src/shared/js/auth-service.js (Supabase branch)

   To return to the local mock for a demo:
     Set MODE = 'local' and hard-reload.
   ============================================================ */

(function () {
  'use strict';

  window.APP_CONFIG = Object.freeze({
    MODE: 'supabase',   // 'local' | 'supabase'

    SUPABASE_URL: 'https://nuyyinagrmpetxpvehrk.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_Wou-9S5XtDLrzGysHZRXqQ_8VlpMpsf',

    /* 
       CRITICAL FIX: 
       Set this to true so the SDK automatically parses the 
       #access_token from the URL when the user clicks the email link.
    */
    SUPABASE_DETECT_SESSION: true
  });
})();