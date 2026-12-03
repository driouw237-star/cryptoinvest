/* ============================================================
   AUTH SERVICE — the ONLY auth entry point for views
   ------------------------------------------------------------
   Dual-mode: uses Supabase Auth in MODE=supabase, DB_LOCAL
   plaintext auth in MODE=local. Views only ever call
   window.AuthService.* — the branch is invisible to them.

   Public surface (both modes return the same shape):
     • signIn(emailOrPhone, password)       → { user } | { error }
     • signUp({ name, email, password, ... }) → { user } | { error }
     • signOut()
     • currentUser()                        → user | null
     • onAuthChange(cb)                     → unsubscribe
     • adminSignIn(email, password, code)   → { admin } | { error }
     • adminSignOut()
     • currentAdmin()                       → admin | null
     • onAdminAuthChange(cb)                → unsubscribe
     • captureReferralFromUrl()             → code | null
     • getPendingReferral()                 → code | null
     • getPendingReferrerName()             → string | null
   ============================================================ */

(function () {
  'use strict';

  var Store = window.Store;
  var LS = window.LS;
  var Valid = window.Validators;
  var SB = (window.APP_CONFIG && window.APP_CONFIG.MODE === 'supabase')
    ? window.supabaseClient
    : null;

  var userListeners = [];
  var adminListeners = [];
  var cachedUser  = null;
  var cachedAdmin = null;

  function notifyUser(u) {
    userListeners.slice().forEach(function (cb) {
      try { cb(u); } catch (e) { /* noop */ }
    });
  }
  function notifyAdmin(a) {
    adminListeners.slice().forEach(function (cb) {
      try { cb(a); } catch (e) { /* noop */ }
    });
  }

  /* ============================================================
     LOCAL MODE
     ============================================================ */
  if (!SB) {
    var DBL = function () { return window.DB_LOCAL; };

    window.AuthService = {

      signIn: function (emailOrPhone, password) {
        var v = Valid.validateLoginInput(emailOrPhone, password);
        if (!v.ok) return { error: v.error };
        var u = DBL().auth.login(emailOrPhone, password);
        if (!u) return { error: 'Invalid email or password' };
        cachedUser = u;
        if (window.AuditLogger) {
          window.AuditLogger.logUserAction(u.id, 'login', { status: 'Success' });
        }
        notifyUser(u);
        return { user: u };
      },

      signUp: function (input) {
        var v = Valid.validateRegistration(input);
        if (!v.ok) return { error: v.error };
        if (DBL().users.getByEmail(input.email)) {
          return { error: 'An account with this email already exists' };
        }
        var code = input.referralCode || Store.get(LS.PENDING_REFERRAL, null);
        var newUser = DBL().auth.register({
          name: input.name,
          email: input.email,
          password: input.password,
          referralCode: code
        });
        if (!newUser) return { error: 'Registration failed' };
        Store.remove(LS.PENDING_REFERRAL);
        cachedUser = newUser;
        notifyUser(newUser);
        return { user: newUser };
      },

      signOut: function () {
        if (window.Realtime) window.Realtime.unsubscribeAll();
        DBL().auth.logout();
        cachedUser = null;
        notifyUser(null);
      },

      currentUser: function () {
        return cachedUser || DBL().auth.getCurrentUser();
      },

      onAuthChange: function (cb) {
        userListeners.push(cb);
        return function () {
          userListeners = userListeners.filter(function (f) { return f !== cb; });
        };
      },

      adminSignIn: function (email, password, code) {
        var cc = Valid.validateAdminCodeShape(code);
        if (!cc.ok) return { error: cc.error };
        var a = DBL().admin.login(email, password, code);
        if (!a) {
          if (window.AuditLogger) window.AuditLogger.logFailedLogin(email);
          return { error: 'Invalid credentials' };
        }
        cachedAdmin = a;
        if (window.AuditLogger) window.AuditLogger.logSuccessfulLogin(a.id, a.name);
        notifyAdmin(a);
        return { admin: a };
      },

      adminSignOut: function () {
        if (window.Realtime) window.Realtime.unsubscribeAll();
        DBL().admin.logout();
        cachedAdmin = null;
        notifyAdmin(null);
      },

      currentAdmin: function () {
        return cachedAdmin || DBL().admin.getCurrentAdmin();
      },

      onAdminAuthChange: function (cb) {
        adminListeners.push(cb);
        return function () {
          adminListeners = adminListeners.filter(function (f) { return f !== cb; });
        };
      },

      captureReferralFromUrl: function () {
        try {
          var ref = new URLSearchParams(window.location.search).get('ref');
          if (ref && ref.length >= 3) {
            Store.set(LS.PENDING_REFERRAL, ref);
            try { window.history.replaceState({}, '', window.location.pathname); } catch (e) {}
            return ref;
          }
        } catch (e) {}
        return null;
      },

      getPendingReferral: function () {
        return Store.get(LS.PENDING_REFERRAL, null);
      },

      getPendingReferrerName: function () {
        var c = this.getPendingReferral();
        if (!c) return null;
        var u = DBL().users.getByReferralCode(c);
        return u ? u.name : null;
      },

      /* Boot hook — App.boot calls this first */
      __boot: function () { return Promise.resolve(null); }
    };

    return;
  }

  /* ============================================================
     SUPABASE MODE
     ============================================================ */

  function logAuthEvent(action, payload) {
    if (window.AuditLogger && window.AuditLogger.logUserAction && cachedUser) {
      try { window.AuditLogger.logUserAction(cachedUser.id, action, payload || {}); } catch (e) {}
    }
  }

  async function hydrateSession(session) {
    if (!session || !session.user) {
      cachedUser = null;
      cachedAdmin = null;
      return;
    }

    /* Pull profile row from app.users */
    var r = await SB.schema('app').from('users')
      .select('*').eq('id', session.user.id).maybeSingle();

    if (!r.data) {
      cachedUser = null;
      return;
    }

    /* Full cache hydrate so views see wallets + transactions */
    if (window.DB_SUPABASE) {
      await window.DB_SUPABASE._hydrate();
      cachedUser = window.DB_SUPABASE._cache.users.get(session.user.id) || null;
    } else {
      cachedUser = window.Models.normalizeUser({
        id: r.data.id,
        name: r.data.full_name,
        email: r.data.email,
        role: r.data.role
      });
    }

    if (cachedUser) notifyUser(cachedUser);

    /* If this user is staff, hydrate admin context */
    if (r.data.role && r.data.role !== 'user') {
      cachedAdmin = {
        id: r.data.id,
        name: r.data.full_name || 'Admin',
        email: r.data.email,
        role: r.data.role === 'super_admin' ? 'Super Admin'
            : r.data.role === 'finance'     ? 'Finance'
            : 'Support Agent',
        twoFactor: !!r.data.two_fa_enabled,
        active: true
      };
      notifyAdmin(cachedAdmin);
    }
  }

  SB.auth.onAuthStateChange(function (event, session) {
    if (event === 'SIGNED_OUT') {
      cachedUser = null;
      cachedAdmin = null;
      notifyUser(null);
      notifyAdmin(null);
      return;
    }
    if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
      hydrateSession(session).catch(function (e) {
        console.error('[authStateChange]', e);
      });
    }
  });

  window.AuthService = {

    /* Boot hook — App.boot awaits this before rendering */
    __boot: async function () {
      var r = await SB.auth.getSession();
      var session = r && r.data && r.data.session;
      if (session) await hydrateSession(session);
      else if (window.DB_SUPABASE) await window.DB_SUPABASE._hydrate();
    },

    signIn: async function (emailOrPhone, password) {
      var v = Valid.validateLoginInput(emailOrPhone, password);
      if (!v.ok) return { error: v.error };

      var r = await SB.auth.signInWithPassword({
        email: emailOrPhone,
        password: password
      });
      if (r.error) return { error: r.error.message };

      await hydrateSession(r.data.session);
      if (!cachedUser) return { error: 'Profile not found' };

      logAuthEvent('login', { status: 'Success' });
      return { user: cachedUser };
    },

    signUp: async function (input) {
      var v = Valid.validateRegistration(input);
      if (!v.ok) return { error: v.error };

      var code = input.referralCode || Store.get(LS.PENDING_REFERRAL, null);

      var su = await SB.auth.signUp({
        email: input.email,
        password: input.password,
        options: { data: { name: input.name, referral_code: code || null } }
      });
      if (su.error) return { error: su.error.message };

      /* Insert profile row (RLS: users_insert_self from 001) */
      var ins = await SB.schema('app').from('users').insert({
        id: su.data.user.id,
        email: input.email.toLowerCase(),
        full_name: input.name,
        role: 'user',
        status: 'active',
        kyc_status: 'unsubmitted'
      });
      if (ins.error) return { error: ins.error.message };

      /* Link referral (server-side RPC) */
      if (code) {
        try {
          await SB.schema('app').rpc('apply_referral_code', {
            p_referee_id: su.data.user.id,
            p_code: code
          });
        } catch (e) { /* non-fatal */ }
      }

      Store.remove(LS.PENDING_REFERRAL);
      await hydrateSession(su.data.session || { user: su.data.user });
      return { user: cachedUser };
    },

    signOut: async function () {
      if (window.Realtime) window.Realtime.unsubscribeAll();
      await SB.auth.signOut();
      cachedUser = null;
      notifyUser(null);
    },

    currentUser: function () { return cachedUser; },

    onAuthChange: function (cb) {
      userListeners.push(cb);
      return function () {
        userListeners = userListeners.filter(function (f) { return f !== cb; });
      };
    },

    adminSignIn: async function (email, password, code) {
      var cc = Valid.validateAdminCodeShape(code);
      if (!cc.ok) return { error: cc.error };

      var r = await SB.auth.signInWithPassword({ email: email, password: password });
      if (r.error) {
        if (window.AuditLogger) window.AuditLogger.logFailedLogin(email);
        return { error: r.error.message };
      }

      var prof = await SB.schema('app').from('users')
        .select('role, full_name, email, two_fa_enabled')
        .eq('id', r.data.user.id).single();

      if (!prof.data || prof.data.role === 'user') {
        await SB.auth.signOut();
        return { error: 'Not an admin account' };
      }

      cachedAdmin = {
        id: r.data.user.id,
        name: prof.data.full_name,
        email: prof.data.email,
        role: prof.data.role === 'super_admin' ? 'Super Admin'
            : prof.data.role === 'finance'     ? 'Finance'
            : 'Support Agent',
        twoFactor: !!prof.data.two_fa_enabled,
        active: true
      };

      if (window.AuditLogger) window.AuditLogger.logSuccessfulLogin(cachedAdmin.id, cachedAdmin.name);
      notifyAdmin(cachedAdmin);

      if (window.DB_SUPABASE) await window.DB_SUPABASE._hydrate();
      return { admin: cachedAdmin };
    },

    adminSignOut: async function () {
      if (window.Realtime) window.Realtime.unsubscribeAll();
      if (cachedAdmin && window.AuditLogger) {
        window.AuditLogger.logLogout(cachedAdmin.id, cachedAdmin.name);
      }
      await SB.auth.signOut();
      cachedAdmin = null;
      notifyAdmin(null);
    },

    currentAdmin: function () { return cachedAdmin; },

    onAdminAuthChange: function (cb) {
      adminListeners.push(cb);
      return function () {
        adminListeners = adminListeners.filter(function (f) { return f !== cb; });
      };
    },

    captureReferralFromUrl: function () {
      try {
        var ref = new URLSearchParams(window.location.search).get('ref');
        if (ref && ref.length >= 3) {
          Store.set(LS.PENDING_REFERRAL, ref);
          try { window.history.replaceState({}, '', window.location.pathname); } catch (e) {}
          return ref;
        }
      } catch (e) {}
      return null;
    },

    getPendingReferral: function () {
      return Store.get(LS.PENDING_REFERRAL, null);
    },

    getPendingReferrerName: function () { return null; }
  };
})();