# Security headers and origin lock-down (manual Cloudflare / server steps)

goriant.com is served by GitHub Pages, which cannot set response headers, so they are added at Cloudflare.
api.goriant.com sets its own nosniff / X-Frame-Options / Referrer-Policy in nginx (`api.goriant.com.conf`);
HSTS for both hosts is set at Cloudflare because TLS terminates there.

## 1. HSTS (both hosts)

Cloudflare → SSL/TLS → Edge Certificates → HTTP Strict Transport Security (HSTS):

- Enable HSTS, `max-age` = 6 months (15552000), Apply to subdomains = **on**, Preload = off (turn on later,
  only once every *.goriant.com host is HTTPS-only), No-Sniff header = on.
- Also: "Always Use HTTPS" = on. SSL/TLS mode should be **Full (strict)** with a Cloudflare Origin
  Certificate on the server (today nginx only listens on :80, so Cloudflare → origin is plain HTTP).

## 2. Response headers for goriant.com (Transform Rule)

Cloudflare → Rules → Transform Rules → Modify Response Header → Create rule

- Name: `goriant.com security headers`
- When: `(http.host eq "goriant.com" or http.host eq "www.goriant.com")`
- Then — **Set static**:

| Header | Value |
| --- | --- |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=()` (fullscreen / gamepad / pointer-lock keep their defaults so game iframes can still be granted them with `allow=`) |
| `Content-Security-Policy-Report-Only` | see below |

No `X-Frame-Options` / `frame-ancestors` yet: game portals may embed goriant.com pages. Add
`frame-ancestors 'self'` once confirmed nothing does.

CSP (Report-Only first; one line in the dashboard). Built from what `src/` and the layouts load:
GA4 (`BaseLayout.astro`, `pages/index.astro`), AdSense (`components/money/AdSlot.astro`, plus its ad frames),
Google Fonts (`BaseLayout.astro`), the API (`public/js/goriant-cloud.js`), game iframes (`src/data/games.ts`),
three.js from jsDelivr (`public/games/Snake3D`), and avatars from the OAuth providers (comments, profiles).

```
default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://www.googletagmanager.com https://pagead2.googlesyndication.com https://*.googlesyndication.com https://*.adtrafficquality.google https://www.google.com https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https://lh3.googleusercontent.com https://avatars.githubusercontent.com https://*.google-analytics.com https://*.googletagmanager.com https://*.googlesyndication.com https://*.doubleclick.net https://*.google.com https://*.gstatic.com; connect-src 'self' https://api.goriant.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://*.googlesyndication.com https://*.adtrafficquality.google https://cdn.jsdelivr.net; frame-src 'self' https://neon.goriant.com https://hearth.goriant.com https://quantum.goriant.com https://rpg.goriant.com https://your-city.goriant.com https://alchecode-td.lamle.workers.dev https://*.googlesyndication.com https://*.doubleclick.net https://www.google.com https://*.adtrafficquality.google; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self' https://api.goriant.com; upgrade-insecure-requests
```

`'unsafe-inline'` / `'unsafe-eval'` are needed by the inline Astro scripts, gtag, AdSense and the Godot /
Phaser builds; tighten later with hashes. Watch the browser console (Report-Only violations) for a week on
the blog, a game page with ads, a /play page of each game and the admin pages, add anything missing, then
rename the header to `Content-Security-Policy`.

## 3. Origin lock-down: only Cloudflare may reach the API server

nginx already trusts `CF-Connecting-IP` only from Cloudflare ranges (`set_real_ip_from`), so a direct
request cannot fake its IP any more. Still close the origin so nobody bypasses Cloudflare (WAF, rate limits):

```sh
# on "star" (ufw example; Cloudflare ranges from https://www.cloudflare.com/ips-v4 and /ips-v6)
for ip in $(curl -fsS https://www.cloudflare.com/ips-v4) $(curl -fsS https://www.cloudflare.com/ips-v6); do
  ufw allow proto tcp from "$ip" to any port 80,443
done
ufw deny 80/tcp && ufw deny 443/tcp   # after the allow rules; keep SSH open
ufw status numbered
```

Alternatives: Cloudflare Tunnel (no inbound ports at all), or Authenticated Origin Pulls (mTLS) once the
origin serves HTTPS. Re-sync the ranges (firewall and `set_real_ip_from`) when Cloudflare changes them.
Also check that the origin IP is not exposed by other DNS records (MX, old A records, other subdomains).

## 4. Cloudflare rate-limiting rule (API)

Security → WAF → Rate limiting rules → Create rule (the free plan allows one rule):

- Name: `api counters and auth`
- When: `(http.host eq "api.goriant.com" and (starts_with(http.request.uri.path, "/api/auth/sign-") or http.request.uri.path matches "^/api/(posts/[^/]+/(view|reactions/[^/]+)|games/[^/]+/play|track|scores/[^/]+|subscribe)$"))`
  (regex `matches` needs a paid plan; on Free, use several `starts_with` / `ends_with` conditions instead)
- Characteristics: IP. Rate: 60 requests / 1 minute. Action: Block for 1 minute (or Managed Challenge
  for `/api/auth/sign-*`).

The API itself also limits these per IP (in memory) and nginx has `limit_req` on the counters and scores.

## 5. DNS audit (*.goriant.com)

The session cookie is shared with every `*.goriant.com` host (`COOKIE_DOMAIN`), so any subdomain that serves
someone else's content (a dangling CNAME to a deleted Pages / Workers / S3 site) can read or plant cookies.
Credentialed CORS is now limited to the hosts in `ALLOWED_ORIGINS` (server/src/auth.js), but the cookie scope
is not. Review the DNS zone regularly: remove records for retired games and anything pointing at a service
you no longer own.
