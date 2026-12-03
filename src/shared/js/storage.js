/* ============================================================
   STORAGE LAYER — pure key/value, no domain logic
   ------------------------------------------------------------
   Wraps localStorage with JSON serialization.
   Falls back to in-memory Map if localStorage unavailable
   (private browsing, quota exceeded, some file:// setups).
   Exposes: window.Store
   ============================================================ */

(function () {
  'use strict';

  /* ---- detect localStorage availability once ---- */
  var memory = new Map();
  var hasLS = (function () {
    try {
      var probe = '__itfx_probe__';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      return true;
    } catch (e) {
      return false;
    }
  })();

  if (!hasLS && typeof console !== 'undefined' && console.warn) {
    console.warn('[Store] localStorage unavailable — using in-memory fallback. Data will not persist across page reloads.');
  }

  /* ---- internal helpers ---- */
  function readRaw(key) {
    if (hasLS) {
      try { return window.localStorage.getItem(key); }
      catch (e) { return null; }
    }
    return memory.has(key) ? memory.get(key) : null;
  }

  function writeRaw(key, value) {
    if (hasLS) {
      try { window.localStorage.setItem(key, value); return true; }
      catch (e) {
        // quota exceeded, private mode late-fail, etc. Fall through to memory.
        memory.set(key, value);
        return false;
      }
    }
    memory.set(key, value);
    return true;
  }

  function removeRaw(key) {
    if (hasLS) {
      try { window.localStorage.removeItem(key); }
      catch (e) { /* noop */ }
    }
    memory.delete(key);
  }

  /* ---- public API ---- */
  window.Store = {

    /**
     * Read a key, JSON-parse it. Returns `fallback` if missing or corrupt.
     * @param {string} key
     * @param {*} [fallback]
     */
    get: function (key, fallback) {
      var raw = readRaw(key);
      if (raw == null || raw === '') return fallback === undefined ? null : fallback;
      try {
        return JSON.parse(raw);
      } catch (e) {
        console.error('[Store] Failed to parse key "' + key + '":', e);
        return fallback === undefined ? null : fallback;
      }
    },

    /**
     * Write a key. Value is JSON-serialized.
     * @param {string} key
     * @param {*} value
     * @returns {boolean} true if persisted to localStorage, false if fell back to memory
     */
    set: function (key, value) {
      var raw;
      try {
        raw = JSON.stringify(value);
      } catch (e) {
        console.error('[Store] Failed to stringify value for key "' + key + '":', e);
        return false;
      }
      return writeRaw(key, raw);
    },

    /** Remove a key. */
    remove: function (key) {
      removeRaw(key);
    },

    /** True if key has any stored value. */
    has: function (key) {
      var raw = readRaw(key);
      return raw != null && raw !== '';
    },

    /**
     * List all keys starting with `prefix`.
     * @param {string} prefix
     * @returns {string[]}
     */
    keysWithPrefix: function (prefix) {
      var keys = [];
      if (hasLS) {
        try {
          for (var i = 0; i < window.localStorage.length; i++) {
            var k = window.localStorage.key(i);
            if (k && k.indexOf(prefix) === 0) keys.push(k);
          }
        } catch (e) { /* noop */ }
      }
      memory.forEach(function (_v, k) {
        if (k.indexOf(prefix) === 0 && keys.indexOf(k) === -1) keys.push(k);
      });
      return keys;
    },

    /**
     * Remove all keys starting with `prefix`.
     * @param {string} prefix
     */
    clearPrefix: function (prefix) {
      var keys = this.keysWithPrefix(prefix);
      for (var i = 0; i < keys.length; i++) removeRaw(keys[i]);
    },

    /** Wipe ALL app keys (every itfx_* key). Does not touch unrelated localStorage. */
    clearAll: function () {
      this.clearPrefix('itfx_');
    },

    /** Raw storage size in bytes (approximate; useful for Admin → System Health). */
    sizeBytes: function () {
      var total = 0;
      if (hasLS) {
        try {
          for (var i = 0; i < window.localStorage.length; i++) {
            var k = window.localStorage.key(i);
            if (!k || k.indexOf('itfx_') !== 0) continue;
            var v = window.localStorage.getItem(k) || '';
            total += k.length + v.length;
          }
        } catch (e) { /* noop */ }
      }
      memory.forEach(function (v, k) { total += k.length + v.length; });
      return total;
    },

    /** True if we're actually persisting to localStorage. */
    isPersistent: function () { return hasLS; }
  };

})();