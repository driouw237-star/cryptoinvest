/* ============================================================
   USER VIEW — REFERRAL
   ------------------------------------------------------------
   Commission program UI:
   - Hero with code, copy link, share
   - 3 stat cards (total referrals, commission earned, pending)
   - "How It Works" 3-step explainer
   - Referral list with status badges
   - Commission ledger (populated by invest.js when a referral
     makes their first investment)
   - Terms box

   Commission rate: 10% (from window.REFERRAL_COMMISSION_RATE).
   Payment is triggered in invest.js via
   DB.referrals.payFirstInvestmentCommission — this view is
   read-only and reflects the result.

   Live updates:
   - user:<id>:wallets   → re-render (commission credits spot USDT)
   ============================================================ */

(function () {
  'use strict';

  var V = window.Views = window.Views || {};
  var unsubs = [];

  /* ---------------- helpers ---------------- */

  function user() { return App.getCurrentUser(); }

  function rate() {
    return typeof window.REFERRAL_COMMISSION_RATE === 'number'
      ? window.REFERRAL_COMMISSION_RATE
      : 0.10;
  }

  function referralLink(code) {
    return 'https://investr-tfxcrypto.com?ref=' + encodeURIComponent(code);
  }

  function computeStats(u) {
    var referrals = Array.isArray(u.referrals) ? u.referrals : [];
    var total = referrals.length;
    var active = referrals.filter(function (r) { return r.status === 'Completed'; }).length;

    var totalCommission = typeof u.referralCommission === 'number' ? u.referralCommission : 0;

    var pendingCommission = referrals
      .filter(function (r) { return r.status === 'Pending' && (r.firstInvestment || 0) > 0; })
      .reduce(function (a, r) { return a + ((r.firstInvestment || 0) * rate()); }, 0);

    /* Also count Pending referrals that haven't invested yet — those
       contribute zero pending commission until they do. */
    return {
      total: total,
      active: active,
      earned: totalCommission,
      pending: pendingCommission
    };
  }

  /* ---------------- partials ---------------- */

  function heroCard(u) {
    var code = u.referralCode || 'ITFX-USER-0000';
    return ''
      + '<div class="referral-hero">'
      +   '<h2>Earn ' + (rate() * 100) + '% Commission</h2>'
      +   '<p>Invite friends to Investr-tfxcrypto. When they make their first investment, '
      +     'you earn ' + (rate() * 100) + '% of that amount instantly — paid directly to your spot wallet.</p>'
      +   '<div class="commission-badge">'
      +     '<i class="fas fa-coins"></i> ' + (rate() * 100) + '% Commission on First Investment'
      +   '</div>'
      +   '<div class="referral-code-box">'
      +     '<div class="rc-label">Your Unique Referral Code</div>'
      +     '<div class="rc-code">' + esc(code) + '</div>'
      +     '<div class="rc-actions">'
      +       '<button class="rc-btn primary" type="button" id="copyCodeBtn">'
      +         '<i class="fas fa-copy"></i> Copy Code</button>'
      +       '<button class="rc-btn secondary" type="button" id="copyLinkBtn">'
      +         '<i class="fas fa-link"></i> Copy Link</button>'
      +       '<button class="rc-btn secondary" type="button" id="shareBtn">'
      +         '<i class="fas fa-share-alt"></i> Share</button>'
      +     '</div>'
      +   '</div>'
      + '</div>';
  }

  function statsCards(stats) {
    return ''
      + '<div class="referral-stats">'
      +   '<div class="referral-stat">'
      +     '<div class="rs-icon" style="background:linear-gradient(135deg,var(--primary),var(--navy))">'
      +       '<i class="fas fa-users"></i></div>'
      +     '<div class="rs-label">Total Referrals</div>'
      +     '<div class="rs-value">' + stats.total + '</div>'
      +     '<div class="rs-sub">' + stats.active + ' active</div>'
      +   '</div>'
      +   '<div class="referral-stat">'
      +     '<div class="rs-icon" style="background:linear-gradient(135deg,var(--success),#15803d)">'
      +       '<i class="fas fa-hand-holding-dollar"></i></div>'
      +     '<div class="rs-label">Commission Earned</div>'
      +     '<div class="rs-value" style="color:var(--success)">' + fmtUSD(stats.earned) + '</div>'
      +     '<div class="rs-sub">Paid to your wallet</div>'
      +   '</div>'
      +   '<div class="referral-stat">'
      +     '<div class="rs-icon" style="background:linear-gradient(135deg,var(--gold),var(--gold-light))">'
      +       '<i class="fas fa-clock"></i></div>'
      +     '<div class="rs-label">Pending Commission</div>'
      +     '<div class="rs-value" style="color:var(--gold)">' + fmtUSD(stats.pending) + '</div>'
      +     '<div class="rs-sub">Awaiting first investment</div>'
      +   '</div>'
      + '</div>';
  }

  function howItWorksCard() {
    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>How It Works</h3></div>'
      +   '<div style="display:flex;flex-direction:column;gap:16px">'
      +     [
            { n: 1, title: 'Share Your Code',
              desc: 'Send your unique referral link or code to friends and family.' },
            { n: 2, title: 'They Sign Up & Invest',
              desc: 'Your friend creates an account using your code and makes their first investment (min $1,000).' },
            { n: 3, title: 'You Earn ' + (rate() * 100) + '% Instantly',
              desc: 'You receive ' + (rate() * 100) + '% of their first investment amount directly to your spot wallet. Example: $1,000 invested → you earn $100.' }
          ].map(function (step) {
            var gold = step.n === 3;
            return ''
              + '<div style="display:flex;gap:14px;align-items:flex-start">'
              +   '<div style="width:32px;height:32px;border-radius:50%;flex-shrink:0;'
              +     'background:' + (gold ? 'linear-gradient(135deg,var(--gold),var(--gold-light))' : 'linear-gradient(135deg,var(--primary),var(--navy))')
              +     ';color:' + (gold ? 'var(--navy)' : '#fff') + ';'
              +     'display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px">'
              +     step.n + '</div>'
              +   '<div>'
              +     '<div style="font-size:14px;font-weight:800;margin-bottom:4px">' + esc(step.title) + '</div>'
              +     '<div style="font-size:12px;color:var(--ts);font-weight:500;line-height:1.5">'
              +       esc(step.desc) + '</div>'
              +   '</div>'
              + '</div>';
          }).join('')
      +   '</div>'
      + '</div>';
  }

  function referralsCard(u) {
    var referrals = Array.isArray(u.referrals) ? u.referrals : [];
    var body = referrals.length === 0
      ? '<div class="empty"><i class="fas fa-user-friends"></i>'
        + '<p>No referrals yet. Share your code to start earning!</p></div>'
      : referrals.slice().reverse().map(function (r) {
          var initial = (r.name || '?').charAt(0).toUpperCase();
          var earned = r.commissionEarned || 0;
          var status = r.status || 'Pending';
          return ''
            + '<div class="referral-list-row">'
            +   '<div class="referral-avatar">' + esc(initial) + '</div>'
            +   '<div class="referral-info">'
            +     '<div class="referral-name">' + esc(r.name || 'Unknown') + '</div>'
            +     '<div class="referral-email">' + esc(r.email || '')
            +       (r.joined ? ' · Joined ' + esc(r.joined) : '') + '</div>'
            +   '</div>'
            +   '<div class="referral-meta">'
            +     '<div class="referral-earned">'
            +       (earned > 0 ? '+' + fmtUSD(earned) : '—') + '</div>'
            +     '<div class="referral-status ' + (status === 'Completed' ? 'active' : 'pending') + '">'
            +       esc(status) + '</div>'
            +   '</div>'
            + '</div>';
        }).join('');

    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Your Referrals'
      +     (referrals.length ? ' <span class="badge info" style="margin-left:8px">' + referrals.length + '</span>' : '')
      +   '</h3></div>'
      +   body
      + '</div>';
  }

  function ledgerCard(u) {
    var ledger = DB.referrals.ledger(u.id);
    var body = (Array.isArray(ledger) && ledger.length)
      ? ledger.slice().reverse().map(function (l) {
          return ''
            + '<div class="wallet-row">'
            +   '<div class="wr-asset">'
            +     '<div class="mkt-icon" style="background:linear-gradient(135deg,var(--success),#15803d)">'
            +       '<i class="fas fa-coins" style="color:#fff;font-size:14px"></i></div>'
            +     '<div class="wr-info">'
            +       '<div class="wr-name">' + esc(l.referralName || 'Referral')
            +         ' · ' + esc(l.planName || 'First Investment') + '</div>'
            +       '<div class="wr-bal">' + esc(l.date || '')
            +         ' · First investment: ' + fmtUSD(l.firstInvestment || 0) + '</div>'
            +     '</div>'
            +   '</div>'
            +   '<div class="wr-value pos">+' + fmtUSD(l.commission || 0) + '</div>'
            + '</div>';
        }).join('')
      : '<div class="empty"><p>No commissions earned yet</p></div>';

    return ''
      + '<div class="card">'
      +   '<div class="card-header"><h3>Commission Ledger</h3></div>'
      +   body
      + '</div>';
  }

  function termsCard() {
    return ''
      + '<div class="info-box"><i class="fas fa-circle-info"></i><span>'
      +   '<strong>Terms:</strong> Commission is paid only on your referral\'s FIRST investment. '
      +   'Minimum investment to qualify is $1,000. Commission is credited to your spot wallet '
      +   'within seconds of the referral\'s investment being confirmed.'
      + '</span></div>';
  }

  /* ---------------- view module ---------------- */

  function render() {
    var u = user();
    if (!u) return '';
    var stats = computeStats(u);
    return ''
      + heroCard(u)
      + statsCards(stats)
      + howItWorksCard()
      + referralsCard(u)
      + ledgerCard(u)
      + termsCard();
  }

  function mount() {
    var u = user();
    if (!u) return;

    /* ------- copy code ------- */
    var copyCode = document.getElementById('copyCodeBtn');
    if (copyCode) {
      copyCode.addEventListener('click', function () {
        copyText(u.referralCode || '');
      });
    }

    /* ------- copy link ------- */
    var copyLink = document.getElementById('copyLinkBtn');
    if (copyLink) {
      copyLink.addEventListener('click', function () {
        copyText(referralLink(u.referralCode || ''));
      });
    }

    /* ------- share ------- */
    var shareBtn = document.getElementById('shareBtn');
    if (shareBtn) {
      shareBtn.addEventListener('click', function () {
        var link = referralLink(u.referralCode || '');
        if (navigator.share) {
          navigator.share({
            title: 'Join Investr-tfxCrypto',
            text: 'Join Investr-tfxCrypto and earn 20-50% ROI on your crypto investments! Use my referral code: ' + u.referralCode,
            url: link
          }).catch(function () { /* user cancelled — noop */ });
        } else {
          copyText(link);
        }
      });
    }

    /* ------- live updates (commission credit) ------- */
    unsubs.push(Realtime.subscribe(CHANNELS.userWallets(u.id), function () {
      /* Re-render only if we're still on referral. */
      var cur = Router.current();
      if (cur.view === 'referral') Router.replace('referral');
    }));
  }

  function unmount() {
    unsubs.forEach(function (u) { try { u(); } catch (e) {} });
    unsubs = [];
  }

  /* ---------------- clipboard ---------------- */

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(function () { Toast.success('Copied to clipboard'); })
        .catch(function () { fallbackCopy(text); });
    } else {
      fallbackCopy(text);
    }
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      Toast.success('Copied to clipboard');
    } catch (e) {
      Toast.error('Copy failed — please copy manually');
    }
  }

  V.referral = { render: render, mount: mount, unmount: unmount };

})();