/* ============================================================
   MODAL — centered dialog with overlay
   ------------------------------------------------------------
   window.Modal.open('<h2>Title</h2><p>Body</p>')
   window.Modal.open('<h2>Wide</h2>', 'wide')
   window.Modal.close()
   window.Modal.isOpen()

   Behaviour:
   - Injects HTML into `#modalContent`, activates `#modalOverlay`
   - Sets `aria-modal="true"` + `role="dialog"`
   - Adds a close button (X) at top-right automatically (unless opts.noClose)
   - Closes on:
       • click of overlay background
       • Escape key
       • click of [data-modal-close] or .modal-close anywhere inside
   - Focuses the first focusable element on open
   - Remembers previously focused element and restores it on close
   - Sizes: 'sm' | 'md' (default) | 'wide' | 'xwide'
   - Only ONE modal is open at a time. Calling open() while open replaces content.

   Requires `#modalOverlay` and `#modalContent` in the DOM
   (both shells have them). Falls back to creating them if missing.
   ============================================================ */

(function () {
  'use strict';

  var OVERLAY_ID  = 'modalOverlay';
  var CONTENT_ID  = 'modalContent';
  var sizeClass   = '';                  /* '', 'wide', 'xwide', 'sm' */
  var lastFocused = null;                /* element that had focus before open */
  var keyHandlerInstalled = false;

  /** Ensure overlay + content exist. */
  function ensure() {
    var overlay = document.getElementById(OVERLAY_ID);
    var content = document.getElementById(CONTENT_ID);
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = OVERLAY_ID;
      overlay.className = 'modal-overlay';
      document.body.appendChild(overlay);
    }
    if (!content) {
      content = document.createElement('div');
      content.id = CONTENT_ID;
      content.className = 'modal';
      overlay.appendChild(content);
    }
    return { overlay: overlay, content: content };
  }

  /** Apply the requested size class to the modal container. */
  function applySize(content, size) {
    var base = 'modal';
    if (size === 'sm')    base += ' modal-sm';
    if (size === 'wide')  base += ' wide';
    if (size === 'xwide') base += ' xwide';
    content.className = base;
  }

  /** Return the first focusable element inside `root`. */
  function firstFocusable(root) {
    if (!root) return null;
    var sel = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
    var nodes = root.querySelectorAll(sel);
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.disabled) continue;
      if (el.offsetParent === null && el.style.position !== 'fixed') continue; /* skip hidden */
      return el;
    }
    return null;
  }

  /** True if the modal is currently shown. */
  function isOpen() {
    var overlay = document.getElementById(OVERLAY_ID);
    return !!(overlay && overlay.classList.contains('active'));
  }

  /**
   * Close the modal.
   * @param {object} [opts]
   * @param {boolean} [opts.silent=false] — skip restoring focus (used on logout)
   */
  function close(opts) {
    opts = opts || {};
    var els = ensure();
    if (!els.overlay.classList.contains('active')) return;
    els.overlay.classList.remove('active');
    els.content.innerHTML = '';
    els.content.className = 'modal';
    sizeClass = '';
    if (!opts.silent && lastFocused && typeof lastFocused.focus === 'function') {
      try { lastFocused.focus(); } catch (e) { /* noop */ }
    }
    lastFocused = null;
  }

  /**
   * Open the modal.
   * @param {string} html — full HTML for the modal body
   * @param {object|string} [opts] — either a size string ('wide', 'xwide', 'sm')
   *   or an options object:
   *     { size?: 'sm'|'wide'|'xwide',
   *       closable?: boolean (default true) — show the X and allow Esc/overlay close,
   *       onClose?: function — called after the modal is removed,
   *       autoFocus?: boolean (default true) }
   */
  function open(html, opts) {
    /* back-compat: open(html, 'wide') */
    if (typeof opts === 'string') opts = { size: opts };
    opts = opts || {};

    var els = ensure();
    lastFocused = document.activeElement;

    /* If a modal is already open, run its onClose before replacing. */
    if (els.overlay.classList.contains('active') && els._onClose) {
      try { els._onClose(); } catch (e) { /* noop */ }
    }
    els._onClose = typeof opts.onClose === 'function' ? opts.onClose : null;

    /* Build the content. */
    var closable = opts.closable !== false;
    var closeBtnHtml = closable
      ? '<button class="modal-close" type="button" data-modal-close aria-label="Close dialog">'
        + '<i class="fas fa-xmark" aria-hidden="true"></i></button>'
      : '';
    els.content.innerHTML = closeBtnHtml + (html == null ? '' : String(html));
    applySize(els.content, opts.size || '');
    sizeClass = opts.size || '';

    /* ARIA. */
    els.overlay.setAttribute('role', 'dialog');
    els.overlay.setAttribute('aria-modal', 'true');
    els.content.setAttribute('role', 'document');

    els.overlay.classList.add('active');

    /* Install global listeners once. */
    installListeners();

    /* Focus the first focusable element (or the content itself). */
    if (opts.autoFocus !== false) {
      setTimeout(function () {
        var f = firstFocusable(els.content) || els.content;
        if (f && typeof f.focus === 'function') {
          try { f.focus(); } catch (e) { /* noop */ }
        }
      }, 30);
    }

    return els.content;
  }

  /* ---------------- global listeners ---------------- */

  function installListeners() {
    if (keyHandlerInstalled) return;
    keyHandlerInstalled = true;

    /* Escape → close */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) {
        /* Allow views to intercept Esc — e.g. multi-step forms. */
        if (window.Modal && typeof window.Modal._escHandler === 'function') {
          var handled = window.Modal._escHandler();
          if (handled === true) return;
        }
        close();
      }
    });

    /* Overlay click → close (only when target IS the overlay). */
    document.addEventListener('click', function (e) {
      if (e.target && e.target.id === OVERLAY_ID) {
        close();
        return;
      }
      /* Any element with [data-modal-close] → close. */
      var btn = e.target && e.target.closest ? e.target.closest('[data-modal-close]') : null;
      if (btn && isOpen()) close();
    });
  }

  /* ---------------- public API ---------------- */

  window.Modal = {
    open: open,
    close: close,
    isOpen: isOpen,

    /**
     * Views that need to intercept Escape (e.g. "unsaved changes" prompt)
     * can set Modal._escHandler = () => true to consume it.
     * Setting it back to null restores default close behaviour.
     */
    _escHandler: null
  };

})();