/* ============================================================
   UTILITIES — pure helpers, no domain logic
   ------------------------------------------------------------
   Exposes: window.Utils, plus convenience globals esc, uid, clone
   ============================================================ */

(function () {
  'use strict';

  /**
   * HTML-escape a value. Use this ANYWHERE user-controlled text is
   * interpolated into innerHTML. Also handles null/undefined safely.
   * @param {*} s
   * @returns {string}
   */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c];
    });
  }

  /**
   * Short random id, e.g. "k7h2x9a". 6 chars — fine for UI keys,
   * not for persistent ids. Use newId() for those.
   */
  function uid() {
    return Math.random().toString(36).slice(2, 8);
  }

  /**
   * Prefixed, time-based unique id. Collision-safe for our purposes.
   * @param {string} prefix — e.g. "usr", "tx", "inv", "ord"
   * @returns {string}  e.g. "usr_1712345678901_a3f9k2"
   */
  function newId(prefix) {
    return (prefix || 'id') + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  }

  /**
   * Trailing debounce.
   * @param {Function} fn
   * @param {number} ms
   * @returns {Function} debounced fn with a .cancel() method
   */
  function debounce(fn, ms) {
    var t = null;
    function wrapped() {
      var args = arguments, ctx = this;
      if (t) clearTimeout(t);
      t = setTimeout(function () {
        t = null;
        fn.apply(ctx, args);
      }, ms);
    }
    wrapped.cancel = function () {
      if (t) { clearTimeout(t); t = null; }
    };
    return wrapped;
  }

  /**
   * Deep clone via JSON. Sufficient for our plain-object data model.
   * @param {*} obj
   * @returns {*}
   */
  function clone(obj) {
    if (obj === undefined || obj === null) return obj;
    return JSON.parse(JSON.stringify(obj));
  }

  /**
   * JSON.parse wrapped in try/catch. Returns fallback on failure.
   * Use this whenever reading untrusted or possibly-corrupt data.
   * @param {string} raw
   * @param {*} fallback
   * @returns {*}
   */
  function safeParse(raw, fallback) {
    if (raw == null || raw === '') return fallback;
    try { return JSON.parse(raw); }
    catch (e) { return fallback; }
  }

  /**
   * Safe property getter with dot path, e.g. get(user, 'wallets.spot.BTC', 0).
   * @param {*} obj
   * @param {string} path
   * @param {*} fallback
   */
  function get(obj, path, fallback) {
    if (obj == null) return fallback;
    var parts = String(path).split('.');
    var cur = obj;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null || typeof cur !== 'object') return fallback;
      cur = cur[parts[i]];
    }
    return cur === undefined ? fallback : cur;
  }

  /**
   * Coerce to number safely. Non-numeric → fallback.
   */
  function toNum(x, fallback) {
    var n = typeof x === 'number' ? x : parseFloat(x);
    return isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
  }

  /**
   * Shallow-equal for primitive state diffs. Not a general-purpose function.
   */
  function shallowEqual(a, b) {
    if (a === b) return true;
    if (a == null || b == null) return false;
    if (typeof a !== 'object' || typeof b !== 'object') return false;
    var ka = Object.keys(a), kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (var i = 0; i < ka.length; i++) {
      if (a[ka[i]] !== b[ka[i]]) return false;
    }
    return true;
  }

  /** document.querySelector shortcut */
  function qs(sel, root) {
    return (root || document).querySelector(sel);
  }

  /** document.querySelectorAll → real Array */
  function qsa(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  /**
   * Attach an event listener that auto-cleans on element removal is overkill
   * here; this is just a convenience signature.
   */
  function on(el, type, handler, opts) {
    if (!el) return function () {};
    el.addEventListener(type, handler, opts || false);
    return function off() { el.removeEventListener(type, handler, opts || false); };
  }

  /**
   * Delay promise — used in mock flows to fake async (auth spinner, etc.).
   */
  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  /* ---- export ---- */
  window.Utils = Object.freeze({
    esc: esc,
    uid: uid,
    newId: newId,
    debounce: debounce,
    clone: clone,
    safeParse: safeParse,
    get: get,
    toNum: toNum,
    shallowEqual: shallowEqual,
    qs: qs,
    qsa: qsa,
    on: on,
    delay: delay
  });

  /* Convenience globals — saves `Utils.` everywhere. */
  window.esc       = esc;
  window.uid       = uid;
  window.newId     = newId;
  window.debounce  = debounce;
  window.clone     = clone;
  window.safeParse = safeParse;

})();