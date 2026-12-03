/* ============================================================
   ROUTER — minimal view-state router
   ------------------------------------------------------------
   Both apps render one view at a time into a container. This
   router is the single source of truth for:
   - current view name
   - view params (e.g. userId for user-detail)
   - back-stack (for the back button)
   - hash sync (so refresh keeps you on the same view)

   It is NOT a URL router in the SPA sense. There is exactly one
   "route table" per app, registered by that app's routes.js.
   The router itself is app-agnostic — user and admin share it.

   Design:
   - register(routes) is called once by each app's routes.js
   - go(viewName, params?) renders and pushes to back-stack
   - back() pops the back-stack and renders
   - replace(viewName, params?) renders without touching the stack
   - current() returns { view, params }
   - subscribe(cb) fires whenever the view changes

   The route table format is:
     { viewName: function(params) -> { render: () -> html, onMount?: fn, onUnmount?: fn } }

   Or for simple views (most cases):
     { viewName: function(params) -> htmlString }

   Exposes: window.Router
   ============================================================ */

(function () {
  'use strict';

  var routes = {};
  var currentView = null;
  var currentParams = {};
  var backStack = [];
  var subscribers = [];
  var rootEl = null;
  var beforeRenderHook = null;

  /* ---------------- internals ---------------- */

  function notify() {
    var snapshot = { view: currentView, params: Object.assign({}, currentParams) };
    subscribers.slice().forEach(function (cb) {
      try { cb(snapshot); } catch (e) { /* noop */ }
    });
  }

  /**
   * Resolve a route entry (function) with params and unwrap the result.
   * A route entry may return:
   *   - a string (simple view)
   *   - an object { render: string|fn, onMount?, onUnmount? }
   *   - nothing (route is expected to manipulate DOM itself — rare)
   */
  function resolveRoute(name, params) {
    var fn = routes[name];
    if (!fn) {
      return { render: '<div class="empty"><p>Page not found: ' + escapeHtml(name) + '</p></div>' };
    }
    var result;
    try {
      result = fn(params || {});
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[Router] Route "' + name + '" threw:', e);
      }
      return {
        render: '<div class="card"><div class="empty">'
              + '<i class="fas fa-triangle-exclamation" style="color:var(--error)"></i>'
              + '<p>Something went wrong rendering this page.</p>'
              + '<p style="font-size:11px;color:var(--tt);margin-top:8px">'
              + escapeHtml(e && e.message ? e.message : 'Unknown error')
              + '</p></div></div>'
      };
    }

    if (result == null) return { render: '' };
    if (typeof result === 'string') return { render: result };
    if (typeof result === 'object') {
      return {
        render: typeof result.render === 'function' ? result.render() : (result.render || ''),
        onMount: typeof result.onMount === 'function' ? result.onMount : null,
        onUnmount: typeof result.onUnmount === 'function' ? result.onUnmount : null
      };
    }
    return { render: String(result) };
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c];
    });
  }

  /* Track onUnmount for the current view so we can call it before
     the next render. */
  var currentOnUnmount = null;

  function render(name, params) {
    if (!rootEl) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[Router] No root element set. Call Router.setRoot(el) before Router.go().');
      }
      return;
    }

    /* Fire previous view's onUnmount. */
    if (typeof currentOnUnmount === 'function') {
      try { currentOnUnmount(); } catch (e) { /* noop */ }
    }

    /* Run the before-render hook (used by apps to enforce auth). */
    if (typeof beforeRenderHook === 'function') {
      var proceed = beforeRenderHook(name, params);
      if (proceed === false) return;
    }

    var resolved = resolveRoute(name, params);

    rootEl.innerHTML = resolved.render || '';
    currentOnUnmount = resolved.onMount ? null : null;  /* unused placeholder */
    /* If the route provided an onUnmount, store it. */
    if (typeof resolved.onUnmount === 'function') {
      currentOnUnmount = resolved.onUnmount;
    }

    currentView = name;
    currentParams = Object.assign({}, params || {});

    if (typeof resolved.onMount === 'function') {
      /* Defer onMount to after paint. */
      setTimeout(function () {
        try { resolved.onMount(); } catch (e) {
          if (typeof console !== 'undefined' && console.error) {
            console.error('[Router] onMount threw for view "' + name + '":', e);
          }
        }
      }, 0);
    }

    notify();
    try { window.scrollTo(0, 0); } catch (e) { /* noop */ }
  }

  /* ---------------- public API ---------------- */

  /**
   * Set the DOM element that view HTML is rendered into.
   * Must be called once per app boot before Router.go().
   * @param {HTMLElement} el
   */
  function setRoot(el) {
    if (!el || typeof el !== 'object') {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[Router.setRoot] Invalid element:', el);
      }
      return;
    }
    rootEl = el;
  }

  /**
   * Register the route table. Called once by the app's routes.js.
   * @param {object} table  { viewName: fn | string }
   */
  function register(table) {
    if (!table || typeof table !== 'object') return;
    routes = Object.assign({}, routes, table);
  }

  /**
   * Navigate to a view and push the current view onto the back-stack.
   * @param {string} view
   * @param {object} [params]
   */
  function go(view, params) {
    if (currentView && currentView !== view) {
      backStack.push({ view: currentView, params: Object.assign({}, currentParams) });
      if (backStack.length > 30) backStack.shift();   /* cap */
    }
    render(view, params || {});
  }

  /**
   * Navigate to a view WITHOUT touching the back-stack (e.g. after login,
   * after a redirect).
   * @param {string} view
   * @param {object} [params]
   */
  function replace(view, params) {
    render(view, params || {});
  }

  /**
   * Pop the back-stack. If empty, go to `fallbackView` (default 'dashboard').
   * @param {string} [fallbackView]
   */
  function back(fallbackView) {
    var target = backStack.pop();
    if (target) {
      render(target.view, target.params);
    } else {
      render(fallbackView || 'dashboard', {});
    }
  }

  /**
   * @returns {{ view: string|null, params: object }}
   */
  function current() {
    return { view: currentView, params: Object.assign({}, currentParams) };
  }

  /**
   * Subscribe to view-change events.
   * @returns {Function} unsubscribe
   */
  function subscribe(cb) {
    if (typeof cb !== 'function') return function () {};
    subscribers.push(cb);
    return function unsubscribe() {
      subscribers = subscribers.filter(function (f) { return f !== cb; });
    };
  }

  /**
   * Install a hook that runs before every render. If the hook returns
   * `false`, the render is aborted. Used to enforce auth.
   *
   * @param {Function} hook  fn(viewName, params) -> boolean|undefined
   */
  function setBeforeRender(hook) {
    beforeRenderHook = (typeof hook === 'function') ? hook : null;
  }

  /**
   * Clear the back-stack (called on logout).
   */
  function clearHistory() {
    backStack = [];
  }

  /**
   * True if the back-stack has anything to go back to.
   */
  function canGoBack() {
    return backStack.length > 0;
  }

  /**
   * Get the size of the back-stack (for debug).
   */
  function historySize() {
    return backStack.length;
  }

  window.Router = Object.freeze({
    setRoot: setRoot,
    register: register,
    go: go,
    replace: replace,
    back: back,
    current: current,
    subscribe: subscribe,
    setBeforeRender: setBeforeRender,
    clearHistory: clearHistory,
    canGoBack: canGoBack,
    historySize: historySize
  });

})();