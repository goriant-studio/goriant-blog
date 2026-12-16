/*!
 * goriant-cloud.js — login + cloud saves for goriant.com and *.goriant.com games.
 *
 * Usage (any page/game):
 *   <script src="https://goriant.com/js/goriant-cloud.js"></script>
 *   const user = await GoriantCloud.getUser();          // null when signed out
 *   await GoriantCloud.save('Snake3D', { best: 120 });  // no-op (returns null) when signed out
 *   const data = await GoriantCloud.load('Snake3D');    // null when signed out / no save
 *   await GoriantCloud.submitScore('Snake3D', 120);      // leaderboard; no-op (null) when signed out
 *   const { top } = await GoriantCloud.leaderboard('Snake3D');
 *
 * Sign in with a Ronin wallet (any EIP-1193 provider: window.ronin.provider, Ronin Waypoint, ...):
 *   const user = await GoriantCloud.signInWithWallet(provider);  // err.code: 'siwe_disabled' | 'user_rejected' | API codes
 *   await GoriantCloud.linkWallet(provider);   // add the wallet to the signed-in account (not a new one)
 *   const list = await GoriantCloud.wallets(); // [{ address, chainId, primary }] or null when signed out
 *
 * The session cookie is shared across *.goriant.com, so signing in on goriant.com
 * also signs the player in on rpg.goriant.com, quantum.goriant.com, etc.
 * Override the API with window.GORIANT_API_URL before loading (e.g. http://localhost:8795 in dev).
 */
(function () {
  if (window.GoriantCloud) return;

  var API = (window.GORIANT_API_URL || 'https://api.goriant.com').replace(/\/$/, '');
  var listeners = [];
  var userPromise = null;

  function request(method, path, body) {
    var opts = { method: method, credentials: 'include', headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    return fetch(API + path, opts).then(function (res) {
      return res.text().then(function (text) {
        var json = null;
        try { json = text ? JSON.parse(text) : null; } catch (e) { /* not json */ }
        if (!res.ok) {
          var err = new Error((json && (json.message || json.error)) || 'HTTP ' + res.status);
          err.status = res.status;
          err.code = json && json.code;
          throw err;
        }
        return json;
      });
    });
  }

  var ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
  var WALLET_STATEMENT = 'Sign in to goriant.com with your Ronin wallet.';

  function utf8Hex(text) {
    var bytes = new TextEncoder().encode(text);
    var hex = '0x';
    for (var i = 0; i < bytes.length; i++) hex += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return hex;
  }

  function walletError(code, message) {
    var err = new Error(message || code);
    err.code = code;
    return err;
  }

  /** EIP-4361 message. domain and chainId come from /api/config, which must match the server's checks. */
  function siweMessage(o) {
    var now = new Date();
    return [
      o.domain + ' wants you to sign in with your Ethereum account:',
      o.address,
      '',
      o.statement || WALLET_STATEMENT,
      '',
      'URI: ' + location.origin,
      'Version: 1',
      'Chain ID: ' + o.chainId,
      'Nonce: ' + o.nonce,
      'Issued At: ' + now.toISOString(),
      'Expiration Time: ' + new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
    ].join('\n');
  }

  /**
   * Hiện lại popup chọn account của ví (EIP-2255 wallet_requestPermissions). Không có thì
   * eth_requestAccounts chỉ trả account đang active, nên ví có nhiều account không chọn được lúc đăng nhập.
   * Ví không hỗ trợ (lỗi 4200 / -32601) thì bỏ qua và dùng account đang active như trước.
   */
  function requestAccountPicker(provider) {
    return provider.request({ method: 'wallet_requestPermissions', params: [{ eth_accounts: {} }] })
      .catch(function (e) {
        if (e && (e.code === 4001 || e.code === 'ACTION_REJECTED')) throw walletError('user_rejected', e.message);
        // Ví không hỗ trợ hoặc lỗi khác: đi tiếp với eth_requestAccounts
        return null;
      });
  }

  /** Asks the wallet for its address and a SIWE signature. Resolves { message, signature, address }. */
  function signWithWallet(provider, statement) {
    if (!provider || typeof provider.request !== 'function') return Promise.reject(walletError('no_wallet'));
    var address;
    return requestAccountPicker(provider)
      .then(function () { return provider.request({ method: 'eth_requestAccounts' }); })
      .then(function (accounts) {
        address = accounts && accounts[0];
        if (!ADDRESS_RE.test(address || '')) throw walletError('no_account');
        return GoriantCloud.getConfig();
      })
      .then(function (config) {
        if (!config || !config.siwe) throw walletError('siwe_disabled');
        return request('POST', '/api/auth/siwe/nonce', {}).then(function (r) {
          return siweMessage({ domain: config.siwe.domain, chainId: config.siwe.chainId, address: address, nonce: r.nonce, statement: statement });
        });
      })
      .then(function (message) {
        return provider.request({ method: 'personal_sign', params: [utf8Hex(message), address] })
          .then(function (signature) { return { message: message, signature: signature, address: address }; });
      })
      .catch(function (e) {
        // EIP-1193: 4001 = user closed / rejected the request.
        if (e && (e.code === 4001 || e.code === 'ACTION_REJECTED')) throw walletError('user_rejected', e.message);
        throw e;
      });
  }

  // Growth Engine M1.5: the blog post read in this tab in the last 30 min (set by PostSource.astro), so a play or
  // a new account that follows it is credited to the post.
  var SOURCE_KEY = 'goriant.sourcePost';
  var SOURCE_TTL = 30 * 60 * 1000;
  var POST_RE = /^[A-Za-z0-9_-]{1,200}$/;

  function sourcePost() {
    try {
      var s = JSON.parse(sessionStorage.getItem(SOURCE_KEY) || 'null');
      if (s && POST_RE.test(s.post) && Date.now() - s.t < SOURCE_TTL) return { post: s.post, lang: s.lang === 'en' ? 'en' : 'vi' };
    } catch (e) { /* storage off */ }
    return null;
  }

  /** A brand-new account (created < 30 min ago) after reading a post: credit the post once per tab. */
  function attributeSignup(user) {
    var src = user && sourcePost();
    if (!src || !user.createdAt || Date.now() - Date.parse(user.createdAt) > SOURCE_TTL) return;
    try {
      if (sessionStorage.getItem(SOURCE_KEY + '.signup') === user.id) return;
      sessionStorage.setItem(SOURCE_KEY + '.signup', user.id);
    } catch (e) { return; }
    request('POST', '/api/funnel/signup', { source_post: src.post, lang: src.lang }).catch(function () { return null; });
  }

  /** Behaviour log (TrafficBeacon): a brand-new account, once per account, with how it was made. */
  function reportSignup(user, method) {
    if (!user || !user.createdAt || Date.now() - Date.parse(user.createdAt) > 10 * 60 * 1000) return;
    try {
      if (localStorage.getItem('gt_signup') === user.id) return;
      localStorage.setItem('gt_signup', user.id);
      method = method || sessionStorage.getItem('gt_signin_with') || 'other';
    } catch (e) { return; }
    if (window.gtEvent) window.gtEvent('signup', method);
  }

  function setUser(user, method) {
    attributeSignup(user);
    reportSignup(user, method);
    userPromise = Promise.resolve(user);
    listeners.forEach(function (fn) { try { fn(user); } catch (e) { console.error(e); } });
    return user;
  }

  var GoriantCloud = {
    apiUrl: API,

    /** Current user ({ id, name, email, image }) or null. Cached; pass true to refetch. */
    getUser: function (refresh) {
      if (!userPromise || refresh) {
        userPromise = request('GET', '/api/auth/get-session')
          .then(function (s) { var u = (s && s.user) || null; attributeSignup(u); reportSignup(u); return u; })
          .catch(function () { return null; });
      }
      return userPromise;
    },

    /** Called with (user|null) whenever sign-in state changes on this page. */
    onAuthChange: function (fn) {
      listeners.push(fn);
      return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
    },

    /** { providers: ['github','google'], emailPassword: true } */
    getConfig: function () {
      return request('GET', '/api/config');
    },

    signUp: function (email, password, name) {
      return request('POST', '/api/auth/sign-up/email', {
        email: email, password: password, name: name || email.split('@')[0],
      }).then(function (r) { return setUser(r.user, 'email'); });
    },

    signIn: function (email, password) {
      return request('POST', '/api/auth/sign-in/email', { email: email, password: password })
        .then(function (r) { return setUser(r.user); });
    },

    /** Redirects the browser to GitHub/Google, then back to `returnTo` (default: this page). */
    signInWithProvider: function (provider, returnTo) {
      try { sessionStorage.setItem('gt_signin_with', provider === 'github' || provider === 'google' ? provider : 'other'); } catch (e) { /* storage off */ }
      return request('POST', '/api/auth/sign-in/social', {
        provider: provider,
        callbackURL: returnTo || location.href,
      }).then(function (r) {
        if (r && r.url) location.href = r.url;
      });
    },

    /** Signs in as the wallet's account (created on first use). Resolves the user. */
    signInWithWallet: function (provider, statement) {
      return signWithWallet(provider, statement)
        .then(function (s) { return request('POST', '/api/auth/siwe/verify', { message: s.message, signature: s.signature }); })
        .then(function () { return GoriantCloud.getUser(true); })
        .then(function (u) { return setUser(u, 'wallet'); });
    },

    /** Adds the wallet to the signed-in account. Resolves [{ address, chainId, primary }]. err.code 'wallet_taken' if another account has it. */
    linkWallet: function (provider, statement) {
      return signWithWallet(provider, statement || 'Link this Ronin wallet to your goriant.com account.')
        .then(function (s) { return request('POST', '/api/wallets/link', { message: s.message, signature: s.signature }); })
        .then(function (r) { return r.wallets; });
    },

    /** Wallets of the signed-in account, or null when signed out. */
    wallets: function () {
      return request('GET', '/api/wallets/me')
        .then(function (r) { return r.wallets; })
        .catch(function (e) { if (e.status === 401) return null; throw e; });
    },

    /** Removes a wallet from the signed-in account. err.code 'last_login_method' for a wallet-only account's last wallet. */
    unlinkWallet: function (address) {
      return request('DELETE', '/api/wallets/' + encodeURIComponent(address)).then(function (r) { return r.wallets; });
    },

    /** True for wallet accounts' placeholder emails (no mailbox; hide them in UI). */
    isWalletEmail: function (email) {
      return /@wallet\.goriant\.com$/i.test(email || '');
    },

    signOut: function () {
      return request('POST', '/api/auth/sign-out', {}).then(function () { return setUser(null); });
    },

    /** Saves any JSON-serialisable value (max ~256KB). Returns { version, updated_at } or null if signed out. */
    save: function (gameId, data) {
      return request('PUT', '/api/saves/' + encodeURIComponent(gameId), { data: data })
        .catch(function (e) { if (e.status === 401) return null; throw e; });
    },

    /** Returns the saved value, or null when signed out / nothing saved. */
    load: function (gameId) {
      return request('GET', '/api/saves/' + encodeURIComponent(gameId))
        .then(function (r) { return r.data; })
        .catch(function (e) { if (e.status === 401 || e.status === 404) return null; throw e; });
    },

    /** Lists the signed-in player's saves: [{ game_id, version, updated_at }]. */
    list: function () {
      return request('GET', '/api/saves').then(function (r) { return r.saves; });
    },

    remove: function (gameId) {
      return request('DELETE', '/api/saves/' + encodeURIComponent(gameId));
    },

    /** Submits a score (non-negative integer). Server keeps the best. Returns { best, improved } or null if signed out. */
    /**
     * Submits a score. Pass { sync: true } when re-sending an old best (e.g. on game load):
     * it then updates the all-time board but not this month's season board.
     */
    submitScore: function (gameId, score, opts) {
      var body = { score: Math.floor(score) };
      if (opts && opts.sync) body.sync = true;
      return request('PUT', '/api/scores/' + encodeURIComponent(gameId), body)
        .catch(function (e) { if (e.status === 401) return null; throw e; });
    },

    /**
     * Public. With gameId: { game_id, season, top: [...] }. Without: { season, games: [{ game_id, players, top }] }.
     * season: omit for all-time, "current" for this month, or "YYYY-MM".
     */
    leaderboard: function (gameId, limit, season) {
      var path = '/api/leaderboard' + (gameId ? '/' + encodeURIComponent(gameId) : '');
      var q = [];
      if (limit) q.push('limit=' + limit);
      if (season) q.push('season=' + encodeURIComponent(season));
      return request('GET', path + (q.length ? '?' + q.join('&') : ''));
    },

    // ---- community ----

    /**
     * Counts a play of a site game slug (e.g. "juice-fruit"); once per visitor per day. Never throws.
     * `place` (post_embed | play_page | portal): where it started; with a post read in this tab in the last
     * 30 min, the play is also credited to that post.
     */
    trackPlay: function (slug, place) {
      var src = sourcePost();
      var body = src ? { source_post: src.post, lang: src.lang, place: place || null } : undefined;
      if (window.gtEvent) window.gtEvent('play', slug);
      return request('POST', '/api/games/' + encodeURIComponent(slug) + '/play', body).catch(function () { return null; });
    },

    /** Slug + lang of the blog post read in this tab in the last 30 min, or null. */
    sourcePost: sourcePost,

    /** { slug: { plays, plays_7d, likes, liked, hot } } for up to 50 slugs. */
    gameStats: function (slugs) {
      return request('GET', '/api/games/stats?ids=' + slugs.map(encodeURIComponent).join(','))
        .then(function (r) { return r.stats; });
    },

    /** Like / unlike a game (signed in). Returns that game's stats. */
    like: function (slug, on) {
      return request(on === false ? 'DELETE' : 'PUT', '/api/games/' + encodeURIComponent(slug) + '/like');
    },

    /** Public profile: { user, me, stats, played, scores, likes, comments, achievements }. */
    profile: function (userId) {
      return request('GET', '/api/users/' + encodeURIComponent(userId));
    },

    /** Renames the signed-in player. */
    rename: function (name) {
      return request('PATCH', '/api/users/me', { name: name }).then(function (r) {
        GoriantCloud.getUser(true).then(setUser);
        return r;
      });
    },

    /** { notifications: [{ id, kind, data, read, created_at }], unread } (signed in). */
    notifications: function (limit) {
      return request('GET', '/api/notifications' + (limit ? '?limit=' + limit : ''));
    },

    /** Marks the given notification ids as read, or all when ids is omitted. */
    markRead: function (ids) {
      return request('POST', '/api/notifications/read', ids ? { ids: ids } : {});
    },

    /** { follows: [{ topic, email, lang }], email_available } (signed in). Topic: "all" or "game:<slug>". */
    follows: function () {
      return request('GET', '/api/follows');
    },

    follow: function (topic, opts) {
      return request('PUT', '/api/follows/' + encodeURIComponent(topic), opts || {});
    },

    unfollow: function (topic) {
      return request('DELETE', '/api/follows/' + encodeURIComponent(topic));
    },

    /** Blog post stats: { slug: { views, reactions: { fire, game, idea, heart }, mine: [kind] } } (max 50 slugs). */
    postStats: function (slugs) {
      return request('GET', '/api/posts/stats?ids=' + slugs.map(encodeURIComponent).join(',')).then(function (r) {
        return r.stats;
      });
    },

    /** Counts one view of a blog post (once per visitor per day on the server). */
    postView: function (slug) {
      return request('POST', '/api/posts/' + encodeURIComponent(slug) + '/view');
    },

    /** Adds (on = true) or removes a reaction ("fire" | "game" | "idea" | "heart"); resolves the post's stats. */
    react: function (slug, kind, on) {
      return request(on ? 'PUT' : 'DELETE', '/api/posts/' + encodeURIComponent(slug) + '/reactions/' + kind);
    },

    /** Most viewed posts: [{ slug, views }]. */
    popularPosts: function (days, limit) {
      return request('GET', '/api/posts/popular?days=' + (days || 30) + '&limit=' + (limit || 5)).then(function (r) {
        return r.posts;
      });
    },

    /** Email-only devlog subscription (double opt-in). website = honeypot field value. */
    subscribe: function (email, lang, website) {
      return request('POST', '/api/subscribe', { email: email, lang: lang, website: website || '' });
    },

    /**
     * On-site nudge for this visitor (proactive marketing): page "play" | "post", game slug, for "post" the slugs
     * of that game's devlogs, and support = true when the site has a way to give (so a support ask may come back).
     * Resolves { nudge: null | { id, game, signed_in, ... }, holdout, id? }; null on error.
     */
    nudge: function (page, game, posts, support) {
      var q = '?page=' + encodeURIComponent(page) + '&game=' + encodeURIComponent(game);
      if (posts && posts.length) q += '&posts=' + posts.map(encodeURIComponent).join(',');
      if (support) q += '&support=1';
      return request('GET', '/api/nudges' + q).catch(function () { return null; });
    },

    /** Reports a nudge action: "shown" | "click" | "dismiss" | "holdout". Fire-and-forget (sendBeacon). */
    nudgeEvent: function (id, action, game) {
      try {
        var body = JSON.stringify({ id: id, action: action, game: game });
        var url = API + '/api/nudges/event';
        if (!(navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: 'text/plain' })))) {
          fetch(url, { method: 'POST', body: body, credentials: 'include', keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(function () {});
        }
      } catch (e) {}
    },

    /**
     * Web Push state in this browser: "unsupported" (no Push API, wrong site, or push off on the server),
     * "denied" (blocked in browser settings), "on" (subscribed) or "off". Push lives on goriant.com only (/sw.js).
     */
    pushState: function () {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        return Promise.resolve('unsupported');
      }
      // /sw.js exists on the main site only, not on the games' *.goriant.com subdomains.
      if (['goriant.com', 'www.goriant.com', 'localhost', '127.0.0.1'].indexOf(location.hostname) < 0) {
        return Promise.resolve('unsupported');
      }
      return GoriantCloud.getConfig()
        .then(function (cfg) {
          if (!cfg || !cfg.push) return 'unsupported';
          if (Notification.permission === 'denied') return 'denied';
          return navigator.serviceWorker.getRegistration('/').then(function (reg) {
            return reg ? reg.pushManager.getSubscription() : null;
          }).then(function (sub) { return sub ? 'on' : 'off'; });
        })
        .catch(function () { return 'unsupported'; });
    },

    /** Asks for notification permission (call from a click), subscribes and registers it with the API. */
    enablePush: function (lang) {
      function key(b64) {
        var pad = '='.repeat((4 - (b64.length % 4)) % 4);
        var raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
        var out = new Uint8Array(raw.length);
        for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
        return out;
      }
      var publicKey;
      return GoriantCloud.getConfig()
        .then(function (cfg) {
          if (!cfg || !cfg.push) throw walletError('push_off', 'Push is off');
          publicKey = cfg.push.publicKey;
          return Notification.requestPermission();
        })
        .then(function (perm) {
          if (perm !== 'granted') throw walletError('push_denied', 'Notifications were not allowed');
          return navigator.serviceWorker.register('/sw.js', { scope: '/' });
        })
        .then(function () { return navigator.serviceWorker.ready; })
        .then(function (reg) {
          return reg.pushManager.getSubscription().then(function (sub) {
            return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(publicKey) });
          });
        })
        .then(function (sub) {
          return request('POST', '/api/push/subscribe', { subscription: sub.toJSON(), lang: lang === 'en' ? 'en' : 'vi' });
        });
    },

    /** Unsubscribes this browser (other browsers of the account keep their push). */
    disablePush: function () {
      return navigator.serviceWorker.getRegistration('/')
        .then(function (reg) { return reg ? reg.pushManager.getSubscription() : null; })
        .then(function (sub) {
          if (!sub) return null;
          var endpoint = sub.endpoint;
          return sub.unsubscribe().then(function () {
            return request('POST', '/api/push/unsubscribe', { endpoint: endpoint });
          });
        });
    },

    /** Reminder emails (rank overtaken, "what's new" after a break): { reminder_emails } (signed in). */
    marketingPrefs: function () {
      return request('GET', '/api/marketing/prefs');
    },

    setReminderEmails: function (on) {
      return request('PUT', '/api/marketing/prefs', { reminder_emails: !!on });
    },

    /** Resolves true when the signed-in player is an active supporter (false for guests or on error). */
    isSupporter: function () {
      return request('GET', '/api/supporters/me')
        .then(function (r) { return !!(r && r.supporter); })
        .catch(function () { return false; });
    },

    /** Public credits: { supporters: [{ id, name, image, since }] }. */
    supporters: function () {
      return request('GET', '/api/supporters');
    },
  };

  window.GoriantCloud = GoriantCloud;
})();
