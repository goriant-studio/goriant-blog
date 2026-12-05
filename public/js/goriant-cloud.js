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

  function setUser(user) {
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
          .then(function (s) { return (s && s.user) || null; })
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
      }).then(function (r) { return setUser(r.user); });
    },

    signIn: function (email, password) {
      return request('POST', '/api/auth/sign-in/email', { email: email, password: password })
        .then(function (r) { return setUser(r.user); });
    },

    /** Redirects the browser to GitHub/Google, then back to `returnTo` (default: this page). */
    signInWithProvider: function (provider, returnTo) {
      return request('POST', '/api/auth/sign-in/social', {
        provider: provider,
        callbackURL: returnTo || location.href,
      }).then(function (r) {
        if (r && r.url) location.href = r.url;
      });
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
    submitScore: function (gameId, score) {
      return request('PUT', '/api/scores/' + encodeURIComponent(gameId), { score: Math.floor(score) })
        .catch(function (e) { if (e.status === 401) return null; throw e; });
    },

    /** Public. With gameId: { game_id, top: [...] }. Without: { games: [{ game_id, players, top }] }. */
    leaderboard: function (gameId, limit) {
      var path = '/api/leaderboard' + (gameId ? '/' + encodeURIComponent(gameId) : '');
      return request('GET', path + (limit ? '?limit=' + limit : ''));
    },

    // ---- community ----

    /** Counts a play of a site game slug (e.g. "juice-fruit"); once per visitor per day. Never throws. */
    trackPlay: function (slug) {
      return request('POST', '/api/games/' + encodeURIComponent(slug) + '/play').catch(function () { return null; });
    },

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
  };

  window.GoriantCloud = GoriantCloud;
})();
