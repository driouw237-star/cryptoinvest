/* ============================================================
   AUDIT LOGGER — convenience wrappers over DB.audit.log
   ------------------------------------------------------------
   Views call AuditLogger.logAdminAction(...) instead of building
   the audit entry by hand. Every admin write path should call
   this exactly once.

   Design:
   - Never throws. Audit is best-effort; if the log write fails,
     the primary action still succeeds.
   - Never reads other state beyond the current admin (from DB).
   - Accepts `before` / `after` as any of: string, number, object,
     array, null/undefined. Objects/arrays are JSON.stringify'd
     with a size cap so a huge diff doesn't bloat localStorage.
   - `reason` is optional and free-form.

   Exposes: window.AuditLogger
   ============================================================ */

(function () {
  'use strict';

  var MAX_DIFF_BYTES = 4096;  /* ~4 KB per before/after */

  /**
   * Safely stringify a value for storage. Truncates oversized values
   * so a single bad audit entry can't blow the localStorage quota.
   */
  function safeStringify(value) {
    if (value === null || value === undefined) return '-';
    if (typeof value === 'string') return value.length > MAX_DIFF_BYTES
      ? value.slice(0, MAX_DIFF_BYTES) + '…[truncated]'
      : value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    try {
      var s = JSON.stringify(value);
      if (s == null) return '-';
      if (s.length > MAX_DIFF_BYTES) return s.slice(0, MAX_DIFF_BYTES) + '…[truncated]';
      return s;
    } catch (e) {
      return '[unserializable]';
    }
  }

  /**
   * Log an admin action.
   *
   * @param {string} action      — verb, e.g. 'edit_user', 'approve_withdrawal'
   * @param {string} target      — human-readable target, e.g. 'Adam Harris (usr_123)'
   * @param {*} [before]         — prior state (any JSON-able value)
   * @param {*} [after]          — new state (any JSON-able value)
   * @param {string} [reason]    — why the action was taken
   * @returns {object|null}      — the audit entry, or null on failure
   */
  function logAdminAction(action, target, before, after, reason) {
    if (!action) return null;
    try {
      if (!window.DB || !window.DB.audit || typeof window.DB.audit.log !== 'function') {
        return null;
      }
      return window.DB.audit.log({
        action: String(action),
        target: target == null ? '-' : String(target),
        before: safeStringify(before),
        after: safeStringify(after),
        reason: reason == null ? '' : String(reason)
      });
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[AuditLogger] Failed to log admin action:', e);
      }
      return null;
    }
  }

  /**
   * Log a user-initiated security-sensitive action (login from new device,
   * 2FA change, password change, withdrawal submission). These don't go
   * into the admin audit log — they go into the user's loginHistory or
   * notifications as appropriate. This is a stub for those call sites.
   *
   * @param {string} userId
   * @param {string} action
   * @param {object} [details]
   */
  function logUserAction(userId, action, details) {
    if (!userId || !action) return null;
    /* Append to user's loginHistory if it's a security event. */
    try {
      if (!window.DB || !window.DB.users) return null;
      var u = window.DB.users.getById(userId);
      if (!u) return null;

      var securityEvents = ['login', 'logout', 'password_change', '2fa_enable', '2fa_disable', 'email_change', 'kyc_submit'];
      if (securityEvents.indexOf(action) >= 0) {
        /* db.js doesn't expose a direct loginHistory append method;
           we update the user with an extended loginHistory array. */
        var history = (u.loginHistory || []).slice();
        history.unshift({
          date: new Date().toLocaleString('en-US'),
          ip: (details && details.ip) || '—',
          loc: (details && details.loc) || '—',
          device: (details && details.device) || action,
          status: (details && details.status) || 'Success'
        });
        window.DB.users.update(userId, { loginHistory: history.slice(0, 50) });
      }
      return { ok: true };
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[AuditLogger] Failed to log user action:', e);
      }
      return null;
    }
  }

  /**
   * Log a failed admin login attempt. These aren't tied to a logged-in
   * admin, so we write directly to the audit log with a synthetic
   * "system" identity.
   */
  function logFailedLogin(email) {
    try {
      if (!window.DB || !window.DB.audit || typeof window.DB.audit.log !== 'function') {
        return null;
      }
      return window.DB.audit.log({
        action: 'admin_login_failed',
        target: String(email || 'unknown'),
        before: '-',
        after: 'failed',
        reason: 'Invalid credentials'
      });
    } catch (e) {
      return null;
    }
  }

  /**
   * Log a successful admin login.
   */
  function logSuccessfulLogin(adminId, adminName) {
    try {
      if (!window.DB || !window.DB.audit || typeof window.DB.audit.log !== 'function') {
        return null;
      }
      return window.DB.audit.log({
        action: 'admin_login',
        target: adminName || adminId || 'admin',
        before: '-',
        after: 'successful',
        reason: ''
      });
    } catch (e) {
      return null;
    }
  }

  /**
   * Log an admin logout.
   */
  function logLogout(adminId, adminName) {
    try {
      if (!window.DB || !window.DB.audit || typeof window.DB.audit.log !== 'function') {
        return null;
      }
      return window.DB.audit.log({
        action: 'admin_logout',
        target: adminName || adminId || 'admin',
        before: '-',
        after: 'logged out',
        reason: ''
      });
    } catch (e) {
      return null;
    }
  }

  window.AuditLogger = Object.freeze({
    logAdminAction: logAdminAction,
    logUserAction: logUserAction,
    logFailedLogin: logFailedLogin,
    logSuccessfulLogin: logSuccessfulLogin,
    logLogout: logLogout
  });

})();