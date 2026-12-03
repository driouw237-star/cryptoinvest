/* ============================================================
   FORMATTERS — display-string helpers
   ------------------------------------------------------------
   No state. Pure input → string.
   Exposes: window.Fmt (and legacy shims fmtUSD, fmtPrice, fmtPct)
   ============================================================ */

(function () {
  'use strict';

  /**
   * USD currency — always 2 decimals with thousands separators.
   *   fmtUSD(1234.5)   → "$1,234.50"
   *   fmtUSD(-3.956)   → "-$3.96"
   *   fmtUSD(0)        → "$0.00"
   *   fmtUSD(null)     → "$0.00"
   */
  function fmtUSD(n) {
    var v = typeof n === 'number' ? n : parseFloat(n);
    if (!isFinite(v)) v = 0;
    var neg = v < 0;
    var abs = Math.abs(v);
    var str = abs.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return (neg ? '-' : '') + '$' + str;
  }

  /**
   * Adaptive-precision price formatter — for crypto amounts that range
   * from 5-digit BTC down to sub-cent PEPE.
   *   fmtPrice(35403.4)   → "35,403.40"
   *   fmtPrice(1978.08)   → "1,978.08"
   *   fmtPrice(56.21)     → "56.21"
   *   fmtPrice(0.53)      → "0.5300"
   *   fmtPrice(0.082)     → "0.0820"
   *   fmtPrice(0.000021)  → "0.00002100"
   *   fmtPrice(0.0000012) → "0.00000120"
   *   fmtPrice(0)         → "0.00"
   *   fmtPrice(null)      → "0.00"
   *
   * Note: no "$" prefix — callers usually prepend it.
   */
  function fmtPrice(n) {
    var v = typeof n === 'number' ? n : parseFloat(n);
    if (!isFinite(v)) v = 0;
    if (v === 0) return '0.00';
    if (v >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
    if (v >= 1)    return v.toFixed(2);
    if (v >= 0.01) return v.toFixed(4);
    if (v >= 0.0001) return v.toFixed(6);
    return v.toFixed(8);
  }

  /**
   * Percent with explicit sign for positive values.
   *   fmtPct(1.87)   → "+1.87%"
   *   fmtPct(-2.34)  → "-2.34%"
   *   fmtPct(0)      → "0.00%"
   */
  function fmtPct(n, decimals) {
    var v = typeof n === 'number' ? n : parseFloat(n);
    if (!isFinite(v)) v = 0;
    var d = decimals == null ? 2 : decimals;
    var sign = v > 0 ? '+' : (v < 0 ? '-' : '');
    return sign + Math.abs(v).toFixed(d) + '%';
  }

  /**
   * Short-format a large number — "1.2K", "3.4M", "1.1B".
   *   fmtCompact(1234)    → "1.2K"
   *   fmtCompact(9876543) → "9.9M"
   */
  function fmtCompact(n) {
    var v = typeof n === 'number' ? n : parseFloat(n);
    if (!isFinite(v)) return '0';
    var abs = Math.abs(v);
    var sign = v < 0 ? '-' : '';
    if (abs >= 1e9)  return sign + (abs / 1e9).toFixed(1)  + 'B';
    if (abs >= 1e6)  return sign + (abs / 1e6).toFixed(1)  + 'M';
    if (abs >= 1e3)  return sign + (abs / 1e3).toFixed(1)  + 'K';
    return sign + abs.toString();
  }

  /**
   * "Nov 9, 2026, 02:30 PM" — used for transaction dates.
   */
  function now() {
    var d = new Date();
    return d.toLocaleString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  /**
   * "Nov 9" — used as day labels in investment payout schedules.
   * Accepts ms timestamp or Date.
   */
  function dateLabel(input) {
    var d = input instanceof Date ? input : new Date(input);
    if (!isFinite(d.getTime())) return '—';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  /**
   * "Just now", "5m ago", "2h ago", "3d ago", or fallback to date.
   * Accepts ms timestamp or Date.
   */
  function relativeTime(input) {
    var t = input instanceof Date ? input.getTime() : Number(input);
    if (!isFinite(t)) return '—';
    var sec = Math.floor((Date.now() - t) / 1000);
    if (sec < 10)     return 'Just now';
    if (sec < 60)     return sec + 's ago';
    if (sec < 3600)   return Math.floor(sec / 60) + 'm ago';
    if (sec < 86400)  return Math.floor(sec / 3600) + 'h ago';
    if (sec < 604800) return Math.floor(sec / 86400) + 'd ago';
    return dateLabel(t);
  }

  /**
   * "itfx_1712345678901_a3f9k2" → "ITFX_…A3F9K2"
   * Used for tx-id display where we want it truncated-but-readable.
   */
  function shortId(id) {
    if (!id) return '—';
    var s = String(id);
    if (s.length <= 12) return s.toUpperCase();
    return s.slice(0, 8).toUpperCase() + '…' + s.slice(-4).toUpperCase();
  }

  /**
   * Truncate a string with ellipsis.
   */
  function truncate(str, max) {
    var s = String(str == null ? '' : str);
    if (s.length <= max) return s;
    return s.slice(0, Math.max(0, max - 1)) + '…';
  }

  window.Fmt = Object.freeze({
    fmtUSD: fmtUSD,
    fmtPrice: fmtPrice,
    fmtPct: fmtPct,
    fmtCompact: fmtCompact,
    now: now,
    dateLabel: dateLabel,
    relativeTime: relativeTime,
    shortId: shortId,
    truncate: truncate
  });

  /* Legacy globals — Batch 3 & 4 views use bare `fmtUSD(...)`. */
  window.fmtUSD       = fmtUSD;
  window.fmtPrice     = fmtPrice;
  window.fmtPct       = fmtPct;
  window.fmtCompact   = fmtCompact;
  window.now          = now;
  window.dateLabel    = dateLabel;
  window.relativeTime = relativeTime;
  window.shortId      = shortId;

})();