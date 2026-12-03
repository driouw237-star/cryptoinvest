/* ============================================================
   SUPABASE CLIENT — IIFE wrapper around the SDK
   ------------------------------------------------------------
   Load order (critical):
     1. https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2
     2. src/shared/js/config.js
     3. src/shared/js/supabase-client.js   (this file)

   Exposes:
     • window.supabaseClient — the SDK client (null in local mode)
     • window.invokeFn(name, body, opts) — Edge Function caller
     • window.getSessionToken() — helper for views needing the JWT

   Works from file:// because:
     - SDK is loaded as a UMD <script>, not ESM
     - Requests carry the anon key as a header, not a cookie
     - No cross-origin credentials required
   ============================================================ */

(function () {
  'use strict';

  /* ── Guard: config must be present ───────────────────────── */
  if (!window.APP_CONFIG) {
    console.error('[sb] config.js not loaded — load it before supabase-client.js');
    window.supabaseClient = null;
    window.invokeFn = function () {
      return Promise.reject(new Error('config.js missing'));
    };
    window.getSessionToken = function () { return Promise.resolve(null); };
    return;
  }

  /* ── Local mode: stub everything so views don't throw ────── */
  if (window.APP_CONFIG.MODE !== 'supabase') {
    window.supabaseClient = null;
    window.invokeFn = function (name) {
      return Promise.reject(new Error('Supabase disabled (MODE=local): ' + name));
    };
    window.getSessionToken = function () { return Promise.resolve(null); };
    return;
  }

  /* ── Supabase mode: verify SDK loaded ────────────────────── */
  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    console.error('[sb] Supabase SDK not loaded. Add this BEFORE config.js:');
    console.error('[sb]   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>');
    window.supabaseClient = null;
    window.invokeFn = function () {
      return Promise.reject(new Error('Supabase SDK missing'));
    };
    window.getSessionToken = function () { return Promise.resolve(null); };
    return;
  }

  /* ── Create the client ───────────────────────────────────── */
  var client;
  try {
    client = window.supabase.createClient(
      window.APP_CONFIG.SUPABASE_URL,
      window.APP_CONFIG.SUPABASE_ANON_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: !!window.APP_CONFIG.SUPABASE_DETECT_SESSION
        }
      }
    );
  } catch (e) {
    console.error('[sb] Failed to create client:', e);
    window.supabaseClient = null;
    window.invokeFn = function () {
      return Promise.reject(new Error('Supabase client init failed'));
    };
    window.getSessionToken = function () { return Promise.resolve(null); };
    return;
  }

  window.supabaseClient = client;

  /* ── invokeFn — Edge Function caller ─────────────────────── */
  /**
   * @param {string} name                     Edge Function name
   * @param {object|FormData} body            JSON body or multipart form
   * @param {object} [opts]
   * @param {string} [opts.idempotencyKey]    sets X-Idempotency-Key
   * @param {string} [opts.correlationId]     sets X-Correlation-Id
   * @returns {Promise<any>}
   */
  window.invokeFn = async function (name, body, opts) {
    opts = opts || {};

    var headers = {};
    if (opts.idempotencyKey) headers['X-Idempotency-Key'] = opts.idempotencyKey;
    if (opts.correlationId)  headers['X-Correlation-Id']  = opts.correlationId;

    /* NOTE: do NOT set Content-Type. The SDK sets application/json
       automatically for objects, and lets the browser set
       multipart/form-data with the boundary for FormData. */
    var res;
    try {
      res = await client.functions.invoke(name, { body: body, headers: headers });
    } catch (netErr) {
      /* Network / CORS failure surfaces here */
      var ne = new Error(netErr && netErr.message ? netErr.message : (name + ' network error'));
      ne.cause = netErr;
      throw ne;
    }

    /* SDK-level error (non-2xx wrapped) */
    if (res.error) {
      var e = new Error(res.error.message || (name + ' failed'));
      e.status = res.error.status;
      e.code   = res.error.code;
      throw e;
    }

    /* Function-returned error payload */
    if (res.data && res.data.error) {
      var d = new Error(res.data.error);
      d.code = res.data.code;
      throw d;
    }

    return res.data;
  };

  /* ── getSessionToken — helper for direct fetch() calls ───── */
  window.getSessionToken = async function () {
    try {
      var r = await client.auth.getSession();
      return (r && r.data && r.data.session) ? r.data.session.access_token : null;
    } catch (e) {
      return null;
    }
  };

  /* ── Debug handle ────────────────────────────────────────── */
  if (window.APP_CONFIG.DEBUG || window.location.search.indexOf('debug=1') >= 0) {
    console.info('[sb] client initialised →', window.APP_CONFIG.SUPABASE_URL);
  }

})();