/**
 * goriant-portal.js — one ad / portal API for every Goriant web game.
 *
 * The game calls the same functions everywhere; the provider decides what really happens:
 *   none              goriant.com default: no ads, outside links allowed
 *   adsense           goriant.com with AdSense H5 game ads (rewarded only, see T2.3)
 *   crazygames        CrazyGames SDK v3
 *   poki              Poki SDK v2
 *   gamedistribution  GameDistribution HTML5 SDK
 *
 * Pick the provider before this file runs:
 *   window.GORIANT_PORTAL = { provider: 'poki' }                         // portal builds
 *   window.GORIANT_PORTAL = { provider: 'gamedistribution', gameId: '…' }
 *   window.GORIANT_PORTAL = { provider: 'adsense', client: 'ca-pub-…', test: true }
 *
 * API (window.GoriantPortal):
 *   init()            → Promise, always resolves (an ad blocker never breaks the game)
 *   loadingDone()     call once the first screen is ready
 *   gameplayStart() / gameplayStop()
 *   midgameAd()       → Promise<void>; call at a natural break (game over → retry). Never blocks for long.
 *   rewardedAd()      → Promise<boolean>; true only when the player watched it to the end
 *   hasRewarded       true when rewardedAd() can show something
 *   allowExternalLinks false on portals: hide links to goriant.com, shops, wallets
 *   onMute(fn)        fn(true) when an ad starts, fn(false) when it ends — mute game audio there
 */
(() => {
  const cfg = Object.assign({ provider: 'none' }, window.GORIANT_PORTAL || {});
  const muteFns = [];
  const setMuted = (m) => muteFns.forEach((fn) => { try { fn(m); } catch (_) { /* ignore */ } });

  const loadScript = (src, attrs = {}) =>
    new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });

  // Midgame ads at most once per 3 minutes on goriant-controlled providers (portals rate-limit themselves).
  let lastMidgame = 0;

  const providers = {
    none: {
      allowExternalLinks: true,
      hasRewarded: false,
      init: async () => {},
      loadingDone() {},
      gameplayStart() {},
      gameplayStop() {},
      midgameAd: async () => {},
      rewardedAd: async () => false,
    },

    crazygames: (() => {
      let sdk = null;
      const ad = (type) =>
        new Promise((resolve) => {
          if (!sdk) return resolve(false);
          sdk.ad.requestAd(type, {
            adStarted: () => setMuted(true),
            adFinished: () => { setMuted(false); resolve(true); },
            adError: () => { setMuted(false); resolve(false); },
          });
        });
      return {
        allowExternalLinks: false,
        get hasRewarded() { return !!sdk; },
        async init() {
          if (!(await loadScript('https://sdk.crazygames.com/crazygames-sdk-v3.js'))) return;
          try {
            await window.CrazyGames.SDK.init();
            sdk = window.CrazyGames.SDK;
            sdk.game.loadingStart?.();
          } catch (_) { sdk = null; }
        },
        loadingDone() { sdk?.game.loadingStop?.(); },
        gameplayStart() { sdk?.game.gameplayStart(); },
        gameplayStop() { sdk?.game.gameplayStop(); },
        midgameAd: async () => { await ad('midgame'); },
        rewardedAd: () => ad('rewarded'),
      };
    })(),

    poki: (() => {
      let ready = false;
      return {
        allowExternalLinks: false,
        get hasRewarded() { return ready; },
        async init() {
          if (!(await loadScript('https://game-cdn.poki.com/scripts/v2/poki-sdk.js'))) return;
          try { await window.PokiSDK.init(); ready = true; } catch (_) { ready = false; }
        },
        loadingDone() { if (ready) window.PokiSDK.gameLoadingFinished(); },
        gameplayStart() { if (ready) window.PokiSDK.gameplayStart(); },
        gameplayStop() { if (ready) window.PokiSDK.gameplayStop(); },
        async midgameAd() {
          if (!ready) return;
          try { await window.PokiSDK.commercialBreak(() => setMuted(true)); } catch (_) { /* ignore */ }
          setMuted(false);
        },
        async rewardedAd() {
          if (!ready) return false;
          try { return !!(await window.PokiSDK.rewardedBreak(() => setMuted(true))); } catch (_) { return false; }
          finally { setMuted(false); }
        },
      };
    })(),

    gamedistribution: (() => {
      let ready = false;
      let pending = null; // { resolve, rewarded, granted }
      const finish = () => {
        setMuted(false);
        if (pending) { const p = pending; pending = null; p.resolve(p.rewarded ? p.granted : true); }
      };
      const show = (type) =>
        new Promise((resolve) => {
          if (!ready || !window.gdsdk || pending) return resolve(false); // one ad at a time
          pending = { resolve, rewarded: type === 'rewarded', granted: false };
          window.gdsdk.showAd(type === 'rewarded' ? 'rewarded' : undefined).catch(finish);
        });
      return {
        allowExternalLinks: false,
        get hasRewarded() { return ready; },
        async init() {
          if (!cfg.gameId) return;
          await new Promise((resolve) => {
            window.GD_OPTIONS = {
              gameId: cfg.gameId,
              onEvent(e) {
                if (e.name === 'SDK_READY') { ready = true; resolve(); }
                else if (e.name === 'SDK_GAME_PAUSE') setMuted(true);
                else if (e.name === 'SDK_REWARDED_WATCH_COMPLETE' && pending) pending.granted = true;
                else if (e.name === 'SDK_GAME_START') finish();
              },
            };
            loadScript('https://html5.api.gamedistribution.com/main.min.js').then((ok) => { if (!ok) resolve(); });
            setTimeout(resolve, 8000);
          });
        },
        loadingDone() {},
        gameplayStart() {},
        gameplayStop() {},
        midgameAd: async () => { await show('interstitial'); },
        rewardedAd: () => show('rewarded'),
      };
    })(),

    // AdSense H5 game ads on goriant.com. Rewarded only by default; supporters never see ads.
    adsense: (() => {
      let ready = false;
      const adBreak = (o) => (window.adsbygoogle = window.adsbygoogle || []).push(o);
      return {
        allowExternalLinks: true,
        get hasRewarded() { return ready; },
        async init() {
          if (!cfg.client || (await isSupporter())) return;
          const attrs = { 'data-ad-client': cfg.client, crossorigin: 'anonymous' };
          if (cfg.test) attrs['data-adbreak-test'] = 'on';
          if (!(await loadScript('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js', attrs))) return;
          adBreak({ preloadAdBreaks: 'on', sound: 'on' });
          ready = true;
        },
        loadingDone() {},
        gameplayStart() {},
        gameplayStop() {},
        midgameAd: () =>
          new Promise((resolve) => {
            if (!ready || !cfg.midgame || Date.now() - lastMidgame < 180000) return resolve();
            lastMidgame = Date.now();
            adBreak({
              type: 'next',
              name: 'midgame',
              beforeAd: () => setMuted(true),
              afterAd: () => setMuted(false),
              adBreakDone: () => resolve(),
            });
          }),
        rewardedAd: () =>
          new Promise((resolve) => {
            if (!ready) return resolve(false);
            let granted = false;
            adBreak({
              type: 'reward',
              name: 'reward',
              beforeAd: () => setMuted(true),
              afterAd: () => setMuted(false),
              beforeReward: (showAdFn) => showAdFn(),
              adViewed: () => { granted = true; },
              adDismissed: () => { granted = false; },
              adBreakDone: () => resolve(granted),
            });
          }),
      };
    })(),
  };

  // Supporters (goriant.com accounts with an active supporter badge) get an ad-free goriant.com.
  async function isSupporter() {
    try {
      const api = window.GORIANT_API_URL || 'https://api.goriant.com';
      const r = await fetch(`${api}/api/supporters/me`, { credentials: 'include' });
      return r.ok && (await r.json()).supporter === true;
    } catch (_) {
      return false;
    }
  }

  const p = providers[cfg.provider] || providers.none;
  let initPromise = null;

  window.GoriantPortal = {
    get name() { return providers[cfg.provider] ? cfg.provider : 'none'; },
    get allowExternalLinks() { return p.allowExternalLinks; },
    get hasRewarded() { return p.hasRewarded; },
    init: () => (initPromise ??= p.init().catch(() => {})),
    loadingDone: () => { try { p.loadingDone(); } catch (_) { /* ignore */ } },
    gameplayStart: () => { try { p.gameplayStart(); } catch (_) { /* ignore */ } },
    gameplayStop: () => { try { p.gameplayStop(); } catch (_) { /* ignore */ } },
    midgameAd: () => p.midgameAd().catch(() => {}),
    rewardedAd: () => p.rewardedAd().catch(() => false),
    onMute: (fn) => { muteFns.push(fn); },
  };
})();
