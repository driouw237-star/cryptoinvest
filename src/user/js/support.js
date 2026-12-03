/* ============================================================
   USER VIEW — SUPPORT (AI chat)
   ------------------------------------------------------------
   Two chat surfaces share one reply engine:

   1. Full-page chat (route 'support'):
      - Header with AI avatar + online badge
      - Message list
      - Suggested prompt chips (first load only)
      - Input + send button

   2. Floating overlay (FAB at bottom-right):
      - Opened via ChatOverlay FAB in the shell
      - Same reply engine, separate message list
      - Session-persistent (in-memory)

   Persistence:
   - Full-page messages: kept in-memory per session. Cleared on reload.
   - Overlay messages: kept in-memory per session.
   - Neither is stored in localStorage — a production system would use
     Supabase Realtime + a support_messages table.

   Reply engine: keyword-based, ~15 branches + fallback.
   ============================================================ */

(function () {
  'use strict';

  var V = window.Views = window.Views || {};

  /* In-memory message history (session only). */
  var pageMessages = [
    { role: 'assistant', text: "Hi there! \u{1F44B} I'm your Investr-tfxCrypto AI assistant. I can help you with deposits, withdrawals, buying crypto, trading, security, referrals, and account questions. What would you like to know?" }
  ];
  var overlayMessages = [
    { role: 'assistant', text: 'Hi! How can I help you today?' }
  ];
  var overlayOpen = false;

  /* ---------------- reply engine ---------------- */

  function generateReply(msg) {
    var m = (msg || '').toLowerCase();

    /* Deposits */
    if (m.indexOf('deposit') >= 0 || m.indexOf('fund my') >= 0 || m.indexOf('add money') >= 0) {
      return "To deposit funds:\n\n"
        + "1. Open the Deposit page from the bottom navigation or Wallet.\n"
        + "2. Pick your method — Bank Transfer, Crypto, Cash App, PayPal, Apple Pay, Revolut, SEPA, and more.\n"
        + "3. Follow the on-screen instructions and send the exact amount.\n\n"
        + "\u26A0\uFE0F Minimum deposit is $10. Deposits below the minimum will be lost.";
    }

    /* Withdrawals */
    if (m.indexOf('withdraw') >= 0 || m.indexOf('cash out') >= 0 || m.indexOf('take out') >= 0) {
      return "To withdraw:\n\n"
        + "1. Open the Withdraw page.\n"
        + "2. Select your method and enter the destination + amount.\n"
        + "3. Confirm and wait 1\u20132 business days for processing.\n\n"
        + "\u26A0\uFE0F Ensure your account is KYC verified before withdrawing.";
    }

    /* Buy */
    if (m.indexOf('buy') >= 0 || m.indexOf('purchase') >= 0) {
      return "You can buy crypto in seconds:\n\n"
        + "1. Tap 'Buy Crypto' on the dashboard or bottom nav.\n"
        + "2. Choose your coin.\n"
        + "3. Select a payment method.\n"
        + "4. Enter your amount and confirm.\n\n"
        + "Minimum purchase is $10. Fee is typically 2%.";
    }

    /* Security */
    if (m.indexOf('2fa') >= 0 || m.indexOf('two factor') >= 0 || m.indexOf('two-factor') >= 0 || m.indexOf('security') >= 0) {
      return "To secure your account:\n\n"
        + "\u2022 Enable 2FA: Profile \u2192 Security \u2192 toggle Two-Factor Auth.\n"
        + "\u2022 Set an Anti-Phishing Code to verify official emails.\n"
        + "\u2022 Review recognized devices regularly.\n"
        + "\u2022 Never share your password or 2FA codes.";
    }

    /* Fees */
    if (m.indexOf('fee') >= 0 || m.indexOf('commission') >= 0) {
      return "Our fees:\n\n"
        + "\u2022 Trading: 0.1% maker / 0.1% taker.\n"
        + "\u2022 Deposits: varies by method.\n"
        + "\u2022 Withdrawals: varies by method.\n"
        + "\u2022 Buy crypto: ~2% processing fee.";
    }

    /* KYC */
    if (m.indexOf('kyc') >= 0 || m.indexOf('verify') >= 0 || m.indexOf('verification') >= 0) {
      return "To complete KYC verification:\n\n"
        + "1. Go to Profile \u2192 Identity Verification.\n"
        + "2. Upload a government-issued ID.\n"
        + "3. Take a selfie when prompted.\n"
        + "4. Submit and wait up to 24 hours for review.";
    }

    /* Password */
    if (m.indexOf('password') >= 0 || m.indexOf('reset') >= 0) {
      return "To reset your password:\n\n"
        + "1. Log out and click 'Forgot Password?'.\n"
        + "2. Enter your registered email.\n"
        + "3. Check your inbox for the reset link.\n"
        + "4. Create a new strong password.";
    }

    /* Referral */
    if (m.indexOf('refer') >= 0 || m.indexOf('invite') >= 0 || m.indexOf('commission') >= 0) {
      return "Referral Program:\n\n"
        + "\u2022 Share your unique referral code with friends.\n"
        + "\u2022 When they sign up and make their FIRST investment, you earn 10% commission!\n"
        + "\u2022 Example: your friend invests $1,000 \u2192 you get $100 instantly.\n\n"
        + "View the Referral page from the sidebar to get your code and track earnings.";
    }

    /* Investments */
    if (m.indexOf('invest') >= 0 || m.indexOf('plan') >= 0 || m.indexOf('starter') >= 0 || m.indexOf('growth') >= 0 || m.indexOf('premium') >= 0) {
      return "Our investment plans:\n\n"
        + "\u2022 Starter: $1,000 \u2013 $10,000 (20% ROI over 7 days)\n"
        + "\u2022 Growth: $10,001 \u2013 $100,000 (30% ROI over 7 days)\n"
        + "\u2022 Premium: $100,001 \u2013 $1,000,000 (50% ROI over 7 days)\n\n"
        + "Returns are credited daily to your spot wallet.";
    }

    /* Payouts */
    if (m.indexOf('payout') >= 0 || m.indexOf('return') >= 0 || m.indexOf('daily') >= 0) {
      return "Your investment returns are credited daily to your spot wallet. "
        + "Each day's payout is automatically added to your available balance.";
    }

    /* Greetings */
    if (m.indexOf('hi') === 0 || m.indexOf('hello') >= 0 || m.indexOf('hey') >= 0) {
      return "Hello! \u{1F44B} I'm here to help with anything on Investr-tfxCrypto — deposits, withdrawals, buying crypto, trading, security, KYC, fees, referrals, and more. What would you like to know?";
    }

    /* Thanks */
    if (m.indexOf('thank') >= 0) {
      return "You're very welcome! \u{1F60A} Is there anything else I can help you with today?";
    }

    /* Bye */
    if (m.indexOf('bye') >= 0 || m.indexOf('goodbye') >= 0) {
      return "Goodbye! Feel free to come back anytime if you have more questions. \u{1F44B}";
    }

    /* Fallback */
    return "Thanks for your message! I can help with:\n\n"
      + "\u2022 Deposits & withdrawals\n"
      + "\u2022 Buying crypto\n"
      + "\u2022 Trading & order types\n"
      + "\u2022 Security & 2FA\n"
      + "\u2022 KYC verification\n"
      + "\u2022 Investment plans & ROI\n"
      + "\u2022 Referral program (10% commission!)\n\n"
      + "Could you tell me a bit more about what you need?";
  }

  /* ---------------- message rendering ---------------- */

  function renderMessageBubble(m, isOverlay) {
    var isUser = m.role === 'user';
    var userName = (App.getCurrentUser() || {}).name || 'You';
    var initial = userName.charAt(0).toUpperCase();

    var avatarInner = isUser
      ? esc(initial)
      : '<i class="fas fa-robot"></i>';

    var bubbleContent = esc(m.text).replace(/\n/g, '<br>');

    return ''
      + '<div class="chat-msg ' + (isUser ? 'user' : 'bot') + '">'
      +   '<div class="chat-avatar">' + avatarInner + '</div>'
      +   '<div class="chat-bubble">' + bubbleContent + '</div>'
      + '</div>';
  }

  function renderMessages(messages, isOverlay) {
    return messages.map(function (m) { return renderMessageBubble(m, isOverlay); }).join('');
  }

  /* ---------------- page ---------------- */

  function suggestionsHTML() {
    if (pageMessages.length > 1) return '';
    var suggestions = [
      'How do I deposit funds?',
      'How long do withdrawals take?',
      'What are the trading fees?',
      'How do I enable 2FA?'
    ];
    return ''
      + '<div class="suggested-prompts" id="supportPrompts">'
      +   suggestions.map(function (s) {
          return '<div class="sp-chip" data-suggestion="' + esc(s) + '">' + esc(s) + '</div>';
        }).join('')
      + '</div>';
  }

  function render() {
    return ''
      + '<div class="card" style="padding:0;overflow:hidden;margin-bottom:0">'
      +   '<div class="ai-page" style="display:flex;flex-direction:column;'
      +       'height:calc(100vh - 220px);min-height:420px;background:rgba(255,255,255,.75);'
      +       'backdrop-filter:blur(12px);border-radius:var(--card-radius);'
      +       'border:1px solid var(--platinum);overflow:hidden">'
      +     '<div style="padding:14px 20px;border-bottom:1px solid var(--platinum);'
      +         'display:flex;align-items:center;gap:12px;'
      +         'background:linear-gradient(135deg,var(--navy),var(--primary));color:#fff">'
      +       '<div style="width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.15);'
      +           'display:flex;align-items:center;justify-content:center;font-size:18px">'
      +         '<i class="fas fa-robot"></i></div>'
      +       '<div style="flex:1">'
      +         '<div style="font-size:14px;font-weight:800">Investr-tfxCrypto AI Assistant</div>'
      +         '<div style="font-size:11px;color:#6EE7B7;font-weight:700;'
      +             'display:flex;align-items:center;gap:5px">'
      +           '\u25CF Online \u2022 Always here to help</div>'
      +       '</div>'
      +     '</div>'
      +     '<div id="supportMsgs" style="flex:1;overflow-y:auto;padding:20px;'
      +         'display:flex;flex-direction:column;gap:16px">'
      +       renderMessages(pageMessages, false)
      +     '</div>'
      +     suggestionsHTML()
      +     '<div style="padding:14px;border-top:1px solid var(--platinum);'
      +         'display:flex;gap:10px;background:rgba(255,255,255,.9)">'
      +       '<input type="text" id="supportInput" '
      +         'placeholder="Ask anything about Investr-tfxCrypto..." '
      +         'style="flex:1;padding:14px 20px;border-radius:999px;'
      +         'background:var(--platinum-light);font-size:14px;font-weight:500">'
      +       '<button id="supportSendBtn" type="button" '
      +         'style="width:50px;height:50px;border-radius:50%;'
      +         'background:linear-gradient(135deg,var(--primary),var(--navy));color:#fff;'
      +         'font-size:17px;flex-shrink:0;display:flex;align-items:center;justify-content:center;cursor:pointer">'
      +         '<i class="fas fa-paper-plane"></i></button>'
      +     '</div>'
      +   '</div>'
      + '</div>';
  }

  function mount() {
    var input = document.getElementById('supportInput');
    var sendBtn = document.getElementById('supportSendBtn');

    if (input) {
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          sendPageMessage();
        }
      });
    }
    if (sendBtn) sendBtn.addEventListener('click', sendPageMessage);

    Utils.qsa('[data-suggestion]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var val = chip.dataset.suggestion;
        var inp = document.getElementById('supportInput');
        if (inp) inp.value = val;
        sendPageMessage();
      });
    });

    scrollPageToBottom();
  }

  function unmount() { /* no subscriptions */ }

  /* ---------------- page send ---------------- */

  function sendPageMessage() {
    var input = document.getElementById('supportInput');
    if (!input) return;
    var txt = (input.value || '').trim();
    if (!txt) return;

    pageMessages.push({ role: 'user', text: txt });
    input.value = '';
    appendPageMessages();

    /* Hide suggestion chips after first user message. */
    var prompts = document.getElementById('supportPrompts');
    if (prompts) prompts.parentNode.removeChild(prompts);

    /* Typing indicator */
    appendTypingIndicator('supportMsgs');

    setTimeout(function () {
      var reply = generateReply(txt);
      pageMessages.push({ role: 'assistant', text: reply });
      appendPageMessages();
    }, 900);
  }

  function appendPageMessages() {
    var container = document.getElementById('supportMsgs');
    if (!container) return;
    container.innerHTML = renderMessages(pageMessages, false);
    scrollPageToBottom();
  }

  function scrollPageToBottom() {
    var el = document.getElementById('supportMsgs');
    if (el) el.scrollTop = el.scrollHeight;
  }

  function appendTypingIndicator(containerId) {
    var container = document.getElementById(containerId);
    if (!container) return;
    var el = document.createElement('div');
    el.className = 'chat-msg bot';
    el.id = 'typingIndicator';
    el.innerHTML = ''
      + '<div class="chat-avatar"><i class="fas fa-robot"></i></div>'
      + '<div class="chat-bubble">\u2026</div>';
    container.appendChild(el);
    container.scrollTop = container.scrollHeight;

    /* Remove on next render */
    var originalRender = appendPageMessages;
    setTimeout(function () {
      var el2 = document.getElementById('typingIndicator');
      if (el2 && el2.parentNode) el2.parentNode.removeChild(el2);
    }, 850);
  }

  /* ---------------- overlay ---------------- */

  function toggleOverlay() {
    overlayOpen = !overlayOpen;
    var panel = document.getElementById('chatOverlayPanel');
    if (panel) panel.classList.toggle('open', overlayOpen);
    if (overlayOpen) {
      renderOverlayMessages();
      setTimeout(function () {
        var inp = document.getElementById('overlayChatInput');
        if (inp) inp.focus();
        var msgs = document.getElementById('overlayChatMsgs');
        if (msgs) msgs.scrollTop = msgs.scrollHeight;
      }, 50);
    }
  }

  function renderOverlayMessages() {
    var container = document.getElementById('overlayChatMsgs');
    if (!container) return;
    container.innerHTML = overlayMessages.map(function (m) {
      var isUser = m.role === 'user';
      var initial = ((App.getCurrentUser() || {}).name || 'You').charAt(0).toUpperCase();
      return ''
        + '<div class="chat-msg ' + (isUser ? 'user' : 'bot') + '">'
        +   '<div class="chat-avatar">' + (isUser ? esc(initial) : '<i class="fas fa-robot"></i>') + '</div>'
        +   '<div class="chat-bubble">' + esc(m.text).replace(/\n/g, '<br>') + '</div>'
        + '</div>';
    }).join('');
    container.scrollTop = container.scrollHeight;
  }

  function sendOverlayMessage() {
    var input = document.getElementById('overlayChatInput');
    if (!input) return;
    var txt = (input.value || '').trim();
    if (!txt) return;

    overlayMessages.push({ role: 'user', text: txt });
    input.value = '';
    renderOverlayMessages();

    setTimeout(function () {
      var reply = generateReply(txt);
      overlayMessages.push({ role: 'assistant', text: reply });
      renderOverlayMessages();
    }, 900);
  }

  /* ---------------- register ---------------- */

  V.support = { render: render, mount: mount, unmount: unmount };

  /* Overlay controller — called from the shell (app.js). */
  window.ChatOverlay = {
    toggle: toggleOverlay,
    isOpen: function () { return overlayOpen; },
    send: sendOverlayMessage,
    renderMessages: renderOverlayMessages
  };

  /* Bind overlay globally (in case shell handlers aren't set). */
  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;
    var fab = target.closest('.chat-overlay-btn');
    if (fab) {
      toggleOverlay();
      return;
    }
    var closeBtn = target.closest('.chat-overlay-header button');
    if (closeBtn) {
      toggleOverlay();
      return;
    }
    var sendBtn = target.closest('.chat-overlay-input button');
    if (sendBtn) {
      sendOverlayMessage();
      return;
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target && e.target.id === 'overlayChatInput') {
      e.preventDefault();
      sendOverlayMessage();
    }
  });

})();