/* ============================================================
   VALIDATORS — input validation (no state, no side effects)
   ------------------------------------------------------------
   All validators return { ok: boolean, error?: string }.
   Views use these BEFORE calling DB methods, so DB never has to
   throw user-facing errors.
   ============================================================ */

(function () {
  'use strict';

  /* ---------------- primitives ---------------- */

  function ok() { return { ok: true }; }
  function fail(error) { return { ok: false, error: error }; }

  /** Reasonable RFC-ish email check (not exhaustive, good enough). */
  function isEmail(s) {
    return typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
  }

  /** Loose phone: at least 7 digits, optionally with +, spaces, dashes, parens. */
  function isPhone(s) {
    if (typeof s !== 'string') return false;
    var digits = s.replace(/[^\d]/g, '');
    return digits.length >= 7 && /^[\+\d\s\-\(\)]+$/.test(s.trim());
  }

  /** True if `s` looks like either an email OR a phone. */
  function isEmailOrPhone(s) {
    return isEmail(s) || isPhone(s);
  }

  /* ---------------- password ---------------- */

  /**
   * Password rule (matches register form spec):
   *   ≥ 8 chars, at least 1 uppercase, 1 lowercase, 1 digit.
   */
  function validatePassword(pwd) {
    if (typeof pwd !== 'string' || pwd.length < 8) {
      return fail('Password must be at least 8 characters');
    }
    if (!/[A-Z]/.test(pwd)) return fail('Password must contain an uppercase letter');
    if (!/[a-z]/.test(pwd)) return fail('Password must contain a lowercase letter');
    if (!/\d/.test(pwd))    return fail('Password must contain a number');
    return ok();
  }

  function validatePasswordMatch(pwd, confirm) {
    if (pwd !== confirm) return fail('Passwords do not match');
    return ok();
  }

  /* ---------------- user registration ---------------- */

  /**
   * Validate a registration payload.
   * @param {object} input { name, email, password, confirmPassword, termsAccepted }
   * @returns {{ok:boolean, error?:string}}
   */
  function validateRegistration(input) {
    var name = (input.name || '').trim();
    var email = (input.email || '').trim();

    if (name.length < 2) return fail('Name must be at least 2 characters');
    if (!isEmail(email)) return fail('Please enter a valid email');

    var pw = validatePassword(input.password);
    if (!pw.ok) return pw;

    if (input.password !== input.confirmPassword) {
      return fail('Passwords do not match');
    }
    if (!input.termsAccepted) {
      return fail('You must accept the Terms of Service');
    }
    return ok();
  }

  /* ---------------- user login ---------------- */

  function validateLoginInput(emailOrPhone, password) {
    if (!emailOrPhone || !isEmailOrPhone(emailOrPhone)) {
      return fail('Please enter a valid email or phone');
    }
    if (!password) return fail('Password is required');
    return ok();
  }

  /* ---------------- money ---------------- */

  /**
   * @param {*} amount
   * @param {number} [min]   — default: > 0
   * @param {number} [max]   — default: no max
   */
  function validateAmount(amount, min, max) {
    var n = typeof amount === 'number' ? amount : parseFloat(amount);
    if (!isFinite(n)) return fail('Enter a valid amount');
    if (min == null ? n <= 0 : n < min) {
      return fail('Amount must be at least ' + (min == null ? '> 0' : min));
    }
    if (max != null && n > max) {
      return fail('Amount must not exceed ' + max);
    }
    return ok();
  }

  /**
   * Validate a positive balance debit: user has `have`, wants to spend `want`.
   */
  function validateSufficientBalance(have, want, asset) {
    var h = parseFloat(have) || 0;
    var w = parseFloat(want) || 0;
    if (w <= 0) return fail('Enter a valid amount');
    if (w > h) return fail('Insufficient ' + (asset || 'balance'));
    return ok();
  }

  /* ---------------- crypto addresses (loose) ---------------- */

  /**
   * Loose crypto address check — not network-specific.
   * We only ensure a plausible string; real validation is done server-side.
   */
  function validateCryptoAddress(addr) {
    var s = (addr || '').trim();
    if (s.length < 10) return fail('Address is too short');
    if (!/^[A-Za-z0-9:\-]+$/.test(s)) return fail('Address contains invalid characters');
    return ok();
  }

  /* ---------------- admin ---------------- */

  /**
   * Admin login must include a 6-digit 2FA code when the admin account
   * requires it. The DB layer double-checks the flag; this validator only
   * verifies the shape (6 digits) if a code was passed at all.
   */
  function validateAdminCodeShape(code) {
    if (!code) return ok();  // some accounts (Support Agent) don't need 2FA
    if (!/^\d{6}$/.test(String(code).trim())) {
      return fail('2FA code must be 6 digits');
    }
    return ok();
  }

  /**
   * Validate a withdrawal submission (used by Admin Withdrawal Queue
   * and user Withdraw form).
   */
  function validateWithdrawal(amount, balance, minWithdrawal) {
    var min = minWithdrawal == null ? 10 : minWithdrawal;
    var a = validateAmount(amount, min);
    if (!a.ok) return a;
    return validateSufficientBalance(balance, amount, 'USDT');
  }

  /**
   * Validate a KYC submission (form-level; not the file bytes).
   */
  function validateKycSubmission(input) {
    if (!input || !input.country) return fail('Country is required');
    if (!input.idUploaded) return fail('Please upload a government ID');
    if (!input.selfieUploaded) return fail('Please take a selfie');
    return ok();
  }

  /* ---------------- export ---------------- */

  window.Validators = Object.freeze({
    isEmail: isEmail,
    isPhone: isPhone,
    isEmailOrPhone: isEmailOrPhone,
    validatePassword: validatePassword,
    validatePasswordMatch: validatePasswordMatch,
    validateRegistration: validateRegistration,
    validateLoginInput: validateLoginInput,
    validateAmount: validateAmount,
    validateSufficientBalance: validateSufficientBalance,
    validateCryptoAddress: validateCryptoAddress,
    validateAdminCodeShape: validateAdminCodeShape,
    validateWithdrawal: validateWithdrawal,
    validateKycSubmission: validateKycSubmission
  });

})();