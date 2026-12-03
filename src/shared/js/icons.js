/* ============================================================
   ICONS — thin Font Awesome helper
   ------------------------------------------------------------
   Views need consistent icon markup. Rather than sprinkle
   `<i class="fas fa-..."></i>` everywhere (easy to typo, hard to
   audit), they call faIcon('check') and get consistent markup.

   Why an allow-list? Prevents accidental drift to icon names that
   Font Awesome 6 free doesn't have. If a new icon is needed, add
   it to ICONS below.
   ============================================================ */

(function () {
  'use strict';

  /* Every icon referenced by the two apps, by short name. */
  var ICONS = {
    /* navigation */
    home:           'fa-house',
    chart:          'fa-chart-line',
    exchange:       'fa-right-left',
    rocket:         'fa-rocket',
    wallet:         'fa-wallet',
    coins:          'fa-coins',
    comments:       'fa-comments',
    gift:           'fa-gift',
    bell:           'fa-bell',
    headset:        'fa-headset',
    user:           'fa-user',
    users:          'fa-users',
    shield:         'fa-shield-halved',
    cog:            'fa-gear',
    history:        'fa-clock-rotate-left',
    heartbeat:      'fa-heart-pulse',
    clipboardCheck: 'fa-clipboard-check',
    idCard:         'fa-id-card',

    /* actions */
    arrowDown:      'fa-arrow-down',
    arrowUp:        'fa-arrow-up',
    arrowLeft:      'fa-arrow-left',
    arrowRight:     'fa-arrow-right',
    cart:           'fa-cart-shopping',
    plus:           'fa-plus',
    plusCircle:     'fa-circle-plus',
    minus:          'fa-minus',
    xmark:          'fa-xmark',
    check:          'fa-check',
    checkCircle:    'fa-circle-check',
    checkDouble:    'fa-check-double',
    eye:            'fa-eye',
    eyeSlash:       'fa-eye-slash',
    copy:           'fa-copy',
    download:       'fa-download',
    paperPlane:     'fa-paper-plane',
    search:         'fa-magnifying-glass',
    filter:         'fa-filter',
    star:           'fa-star',
    trash:          'fa-trash',
    pencil:         'fa-pen',
    tag:            'fa-tag',
    lock:           'fa-lock',
    key:            'fa-key',
    signOut:        'fa-right-from-bracket',
    signIn:         'fa-right-to-bracket',
    bell_slash:     'fa-bell-slash',

    /* finance / crypto */
    bank:           'fa-building-columns',
    university:     'fa-building-columns',
    creditCard:     'fa-credit-card',
    bitcoin:        'fa-bitcoin-sign',
    dollar:         'fa-dollar-sign',
    euro:           'fa-euro-sign',
    paypal:         'fa-paypal',
    apple:          'fa-apple',
    google:         'fa-google',
    'r':            'fa-r',
    'v':            'fa-v',
    'z':            'fa-z',
    's':            'fa-s',
    walletArrow:    'fa-arrow-right-arrow-left',
    trophy:         'fa-trophy',
    handshake:      'fa-handshake',
    handHolding:    'fa-hand-holding-dollar',

    /* status / feedback */
    info:           'fa-circle-info',
    warning:        'fa-triangle-exclamation',
    error:          'fa-circle-exclamation',
    success:        'fa-circle-check',
    clock:          'fa-clock',
    hourglass:      'fa-hourglass-half',
    spinner:        'fa-spinner',

    /* misc UI */
    bars:           'fa-bars',
    times:          'fa-xmark',
    robot:          'fa-robot',
    pulse:          'fa-heart-pulse',
    stream:         'fa-bars-staggered',
    stickyNote:     'fa-note-sticky',
    share:          'fa-share',
    heart:          'fa-heart',
    bookmark:       'fa-bookmark',
    comment:        'fa-comment',
    qrcode:         'fa-qrcode',
    chevronDown:    'fa-chevron-down',
    chevronUp:      'fa-chevron-up',
    external:       'fa-arrow-up-right-from-square',
    globe:          'fa-globe',
    list:           'fa-list',
    shieldAlt:      'fa-shield',
    lightning:      'fa-bolt',
    fire:           'fa-fire',
    network:        'fa-network-wired'
  };

  /* Known Font Awesome 6 style prefixes we use. */
  var STYLE_FA = 'fas';            /* solid */
  var STYLE_FAR = 'far';           /* regular (rarely used) */
  var STYLE_FAB = 'fab';           /* brands */

  /* Which icons are brand icons (fab) vs solid (fas)? */
  var BRAND_ICONS = { paypal: true, apple: true, google: true };

  /**
   * Build an `<i>` element string.
   * @param {string} name — short key from ICONS
   * @param {object} [opts]
   * @param {string} [opts.extraClass] — additional classes appended after fa-name
   * @param {string} [opts.style] — inline style attribute value
   * @param {string} [opts.title] — adds title attribute (tooltip)
   * @param {boolean} [opts.ariaHidden] — default true; set false for icon-only buttons
   * @returns {string}
   */
  function faIcon(name, opts) {
    opts = opts || {};
    var className = ICONS[name];
    if (!className) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[faIcon] Unknown icon "' + name + '". Add it to ICONS in icons.js.');
      }
      className = 'fa-circle-question';
    }
    var style = BRAND_ICONS[name] ? STYLE_FAB : STYLE_FA;
    var attrs = [];
    var fullClass = style + ' ' + className;
    if (opts.extraClass) fullClass += ' ' + opts.extraClass;
    attrs.push('class="' + fullClass + '"');
    if (opts.style)     attrs.push('style="' + opts.style + '"');
    if (opts.title)     attrs.push('title="' + String(opts.title).replace(/"/g, '&quot;') + '"');
    attrs.push('aria-hidden="' + (opts.ariaHidden === false ? 'false' : 'true') + '"');
    return '<i ' + attrs.join(' ') + '></i>';
  }

  /**
   * Get just the Font Awesome class string (no HTML wrapper).
   * Useful when the caller is building markup conditionally.
   */
  function faClass(name) {
    var c = ICONS[name] || 'fa-circle-question';
    var style = BRAND_ICONS[name] ? STYLE_FAB : STYLE_FA;
    return style + ' ' + c;
  }

  /** True if the short name exists in the allow-list. */
  function hasIcon(name) {
    return Object.prototype.hasOwnProperty.call(ICONS, name);
  }

  window.Icons = Object.freeze({
    faIcon: faIcon,
    faClass: faClass,
    hasIcon: hasIcon,
    list: Object.freeze(Object.keys(ICONS))
  });

  /* Convenience global */
  window.faIcon = faIcon;

})();