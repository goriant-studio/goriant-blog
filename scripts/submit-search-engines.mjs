#!/usr/bin/env node
// Submit sitemaps to Google Search Console API (W5.1) + ping IndexNow for Bing/Yandex/Cốc Cốc/ChatGPT (W5.2).
// Runs in .github/workflows/deploys.yml right after GitHub Pages finishes deploying.
//
// Env:
//   GOOGLE_SERVICE_ACCOUNT_JSON  Service account JSON key (needs "Full" user permission in Search Console to PUT sitemaps)
//   GSC_SITE                     Search Console property (default: sc-domain:goriant.com)
//   SITE_ORIGIN                  Public site origin (default: https://goriant.com)
import { createSign } from 'node:crypto';

const ORIGIN = (process.env.SITE_ORIGIN || 'https://goriant.com').replace(/\/$/, '');
const HOST = new URL(ORIGIN).hostname;
const SITEMAPS = [`${ORIGIN}/sitemap-index.xml`, `${ORIGIN}/sitemap-0.xml`];
const INDEXNOW_KEY = '7f9c4e2a1b8d6f3e5c0a9b2d4e7f1a3c';
const GSC_SCOPE = 'https://www.googleapis.com/auth/webmasters';

const b64url = (buf) => Buffer.from(buf).toString('base64url');
const warn = (msg) =>
  console.log(process.env.GITHUB_ACTIONS ? `::warning title=Search Engine Submit::${msg}` : `warning: ${msg}`);

async function getGoogleToken(key) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(
    JSON.stringify({
      iss: key.client_email,
      scope: GSC_SCOPE,
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  );
  const sig = createSign('RSA-SHA256').update(`${head}.${claim}`).sign(key.private_key, 'base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${head}.${claim}.${sig}`,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Google OAuth token failed: HTTP ${res.status} ${json.error_description || json.error || ''}`);
  return json.access_token;
}

async function submitGoogleSearchConsole() {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    warn('GOOGLE_SERVICE_ACCOUNT_JSON is not set; skipping Google Search Console sitemap submission.');
    return;
  }

  const key = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  console.log(`Google Search Console: authenticating as ${key.client_email}`);
  const token = await getGoogleToken(key);
  const headers = { Authorization: `Bearer ${token}` };

  // List visible properties first so we know exact property URL & permissionLevel
  const sitesRes = await fetch('https://searchconsole.googleapis.com/webmasters/v3/sites', {
    headers,
    signal: AbortSignal.timeout(20_000),
  });
  const sitesJson = await sitesRes.json().catch(() => ({}));
  const entries = sitesJson.siteEntry ?? [];
  console.log(
    'Search Console visible properties:',
    entries.length ? entries.map((e) => `${e.siteUrl} (${e.permissionLevel})`).join(', ') : '(none)',
  );

  const preferred = process.env.GSC_SITE || `sc-domain:${HOST}`;
  const matching = entries.filter(
    (e) => e.siteUrl === preferred || e.siteUrl === `${ORIGIN}/` || e.siteUrl.includes(HOST),
  );
  const targets = matching.length ? matching : [{ siteUrl: preferred, permissionLevel: 'unknown' }];

  for (const target of targets) {
    const siteEnc = encodeURIComponent(target.siteUrl);
    for (const sm of SITEMAPS) {
      const smEnc = encodeURIComponent(sm);
      const putUrl = `https://searchconsole.googleapis.com/webmasters/v3/sites/${siteEnc}/sitemaps/${smEnc}`;
      const putRes = await fetch(putUrl, {
        method: 'PUT',
        headers,
        signal: AbortSignal.timeout(20_000),
      });
      if (putRes.ok) {
        console.log(`✓ Submitted ${sm} to Google Search Console (${target.siteUrl}) [HTTP ${putRes.status}]`);
      } else {
        const errJson = await putRes.json().catch(() => ({}));
        const msg = errJson.error?.message || `HTTP ${putRes.status}`;
        if (putRes.status === 403) {
          warn(
            `Cannot submit ${sm} to ${target.siteUrl} (HTTP 403: ${msg}). ` +
              `Service account ${key.client_email} has permission "${target.permissionLevel}". ` +
              `In Google Search Console → Settings → Users and permissions, change ${key.client_email} from Restricted to Full.`,
          );
        } else {
          warn(`Failed submitting ${sm} to ${target.siteUrl}: ${msg}`);
        }
      }
    }

    // Read current sitemap status in GSC
    const listRes = await fetch(`https://searchconsole.googleapis.com/webmasters/v3/sites/${siteEnc}/sitemaps`, {
      headers,
      signal: AbortSignal.timeout(20_000),
    });
    if (listRes.ok) {
      const listJson = await listRes.json().catch(() => ({}));
      for (const item of listJson.sitemap ?? []) {
        console.log(
          `  GSC sitemap status: ${item.path} | lastSubmitted=${item.lastSubmitted ?? 'n/a'} | lastDownloaded=${item.lastDownloaded ?? 'n/a'} | pending=${item.isPending} | errors=${item.errors ?? 0} | warnings=${item.warnings ?? 0}`,
        );
      }
    }
  }
}

async function submitIndexNow() {
  const smRes = await fetch(`${ORIGIN}/sitemap-0.xml`, { signal: AbortSignal.timeout(20_000) });
  if (!smRes.ok) {
    warn(`IndexNow: could not fetch ${ORIGIN}/sitemap-0.xml (HTTP ${smRes.status})`);
    return;
  }
  const xml = await smRes.text();
  const urlList = [...xml.matchAll(/<loc>(https?:\/\/[^<]+)<\/loc>/g)].map((m) => m[1]);
  if (!urlList.length) {
    warn('IndexNow: 0 URLs found in sitemap-0.xml');
    return;
  }

  const payload = {
    host: HOST,
    key: INDEXNOW_KEY,
    keyLocation: `${ORIGIN}/${INDEXNOW_KEY}.txt`,
    urlList,
  };

  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20_000),
  });
  if (res.ok || res.status === 202) {
    console.log(`✓ IndexNow accepted ${urlList.length} URLs for ${HOST} (Bing / Yandex / Cốc Cốc / DuckDuckGo) [HTTP ${res.status}]`);
  } else {
    const text = await res.text().catch(() => '');
    warn(`IndexNow returned HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
}

async function main() {
  await submitGoogleSearchConsole();
  await submitIndexNow();
}

main().catch((err) => {
  warn(err.message || String(err));
});
