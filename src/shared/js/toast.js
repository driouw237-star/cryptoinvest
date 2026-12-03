/* ============================================================
   TOAST — transient notification bar at the top of the viewport
   ------------------------------------------------------------
   window.Toast.show('Saved', 'success')
   window.Toast.show('Missing field', 'error', 5000)
   window.Toast.success('...'), .error(...), .warn(...), .info(...)

   Behaviour:
   - Stacks vertically (newest on top)
   - Auto-dismiss after `duration` (default 3000ms); pass 0 to disable
   - Fade-out animation on dismiss
   - Max 5 visible at once (oldest auto-dismissed to make room)
   - Requires a `#toastWrap` container in the DOM (both shells have one)

   No dependencies beyond the DOM.
   ============================================================ */

(function () {
  'use strict';

  var WRAP_ID = 'toastWrap';
  var MAX_VISIBLE = 5;
  var DEFAULT_DURATION = 3000;
  var active = [];

  /** Ensure the toast container exists. Creates one if missing. */
  function ensureWrap() {
    var wrap = document.getElementById(WRAP_ID);
    if (wrap) return wrap;
    wrap = document.createElement('div');
    wrap.id = WRAP_ID;
    wrap.className = 'toast-wrap';
    wrap.setAttribute('role', 'status');
    wrap.setAttribute('aria-live', 'polite');
    document.body.appendChild(wrap);
    return wrap;
  }

  /** Map type → Font Awesome class (solid). */
  function iconClassFor(type) {
    switch (type) {
      case 'success': return 'fas fa-circle-check';
      case 'error':   return 'fas fa-circle-exclamation';
      case 'warn':    return 'fas fa-triangle-exclamation';
      case 'info':
      default:        return 'fas fa-circle-info';
    }
  }

  /** Remove a single toast element and its tracking entry. */
  function removeToast(el) {
    var idx = active.indexOf(el);
    if (idx >= 0) active.splice(idx, 1);
    if (!el || !el.parentNode) return;
    el.style.opacity = '0';
    el.style.transform = 'translateY(-20px)';
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 260);
  }

  /** Trim to MAX_VISIBLE by removing oldest first. */
  function trimStack() {
    while (active.length >= MAX_VISIBLE) {
      removeToast(active[0]);
    }
  }

  /**
   * Show a toast.
   * @param {string} msg — text (plain text — HTML is escaped by us)
   * @param {'info'|'success'|'error'|'warn'} [type='info']
   * @param {number} [duration=3000] — ms; 0 disables auto-dismiss
   */
  function show(msg, type, duration) {
    type = type || 'info';
    var dur = (duration === 0) ? 0 : (typeof duration === 'number' ? duration : DEFAULT_DURATION);

    var wrap = ensureWrap();
    trimStack();

    var el = document.createElement('div');
    el.className = 'toast ' + type;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');

    /* Build icon + text. Text is set via textContent to avoid XSS. */
    var icon = document.createElement('i');
    icon.className = iconClassFor(type);
    icon.setAttribute('aria-hidden', 'true');

    var span = document.createElement('span');
    span.textContent = String(msg == null ? '' : msg);

    el.appendChild(icon);
    el.appendChild(span);

    /* Click to dismiss. */
    el.style.cursor = 'pointer';
    el.title = 'Click to dismiss';
    el.addEventListener('click', function () { removeToast(el); });

    wrap.appendChild(el);
    active.push(el);

    if (dur > 0) {
      setTimeout(function () { removeToast(el); }, dur);
    }
    return el;
  }

  /* Convenience wrappers */
  function success(msg, duration) { return show(msg, 'success', duration); }
  function error(msg, duration)   { return show(msg, 'error',   duration); }
  function warn(msg, duration)    { return show(msg, 'warn',    duration); }
  function info(msg, duration)    { return show(msg, 'info',    duration); }

  /** Remove every active toast immediately. */
  function clear() {
    active.slice().forEach(function (el) { removeToast(el); });
  }

  window.Toast = Object.freeze({
    show: show,
    success: success,
    error: error,
    warn: warn,
    info: info,
    clear: clear
  });

})();