#!/usr/bin/env node
// Daily marketing brief (Growth Engine M1.1 + M1.2, M2.2 cadence, M2.3 idea queue, M2.4 search ideas, M2.5 old posts, M3.2 Reddit turns, M3.5 channels): numbers from
// GET /api/admin/brief + the blog frontmatter, as Markdown, emailed to the owner (POST /api/admin/brief/email: the
// server picks the recipient) and/or sent to a private Discord channel.
//
//   BRIEF_TOKEN=... DISCORD_BRIEF_WEBHOOK=... node scripts/marketing-brief.mjs
//   node scripts/marketing-brief.mjs --dry-run          # print only
//
// Env: BRIEF_API (default https://api.goriant.com), BRIEF_TOKEN (same as the server's; also needed for email),
// DISCORD_BRIEF_WEBHOOK (optional).
// Optional (M1.3, M1.4): GOOGLE_SERVICE_ACCOUNT_JSON, GSC_SITE, GA4_PROPERTY_ID — see scripts/google-data.mjs.
// The API failing is never silent: a short brief (blog cadence + the error) is still sent, then the run fails.
// Alerts are fixed rules (no AI): see `alerts()`.
import { readdir, readFile, appendFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ga4, GA4_EVENTS, googleConfigured, LOW_CTR, searchConsole, SEO_FOCUS } from './google-data.mjs';
import { loadIdeas } from './ideas.mjs';
import { redditDue } from './channels.mjs';
import { REFRESH_SHOWN, refreshCandidates } from './refresh-posts.mjs';
import { SEARCH_IDEAS_SHOWN, searchGaps } from './search-ideas.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = (process.env.BRIEF_API || 'https://api.goriant.com').replace(/\/$/, '');
const TOKEN = process.env.BRIEF_TOKEN || '';
const WEBHOOK = process.env.DISCORD_BRIEF_WEBHOOK || '';
const DRY = process.argv.includes('--dry-run');
const LANGS = ['vi', 'en'];
const DISCORD_MAX = 1900;

// Cadence rules (M2.2)
const NUDGE_DAYS = 14;
const ALARM_DAYS = 30;
const IDEAS_MIN = 5; // open ideas in the queue (M2.3)
const IDEAS_SHOWN = 3;
// Traffic rules
const DROP_SHARE = 0.3; // 7-day visits down ≥ 30% …
const DROP_MIN_PREV = 20; // … when the previous 7 days had at least this many
const DEAD_CHANNEL_MIN = 20; // a source with this many visitors in 28 days and no player

// ---------------------------------------------------------------- blog frontmatter
const todayVN = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const dayDiff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);

function frontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return {};
  const out = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z]+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    out[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

async function readPosts() {
  const posts = [];
  for (const lang of LANGS) {
    const dir = join(ROOT, 'src', 'content', `blog-${lang}`);
    for (const file of await readdir(dir)) {
      if (!/\.mdx?$/.test(file)) continue;
      const fm = frontmatter(await readFile(join(dir, file), 'utf8'));
      const date = /^\d{4}-\d{2}-\d{2}/.exec(fm.date || '')?.[0];
      if (!date || fm.draft === 'true' || fm.unlisted === 'true') continue;
      posts.push({ lang, slug: file.replace(/\.mdx?$/, ''), title: fm.title || file, date, canonicalTo: fm.canonicalTo });
    }
  }
  return posts.sort((a, b) => b.date.localeCompare(a.date));
}

function cadence(posts, today) {
  const published = posts.filter((p) => p.date <= today);
  const per = {};
  for (const lang of LANGS) {
    const last = published.find((p) => p.lang === lang);
    per[lang] = {
      last,
      days: last ? dayDiff(today, last.date) : null,
      last30: published.filter((p) => p.lang === lang && dayDiff(today, p.date) < 30).length,
    };
  }
  const scheduled = posts.filter((p) => p.date > today);
  // A recent post in one language with no file of the same slug in the other one.
  const slugs = Object.fromEntries(LANGS.map((l) => [l, new Set(posts.filter((p) => p.lang === l).map((p) => p.slug))]));
  const unpaired = published.filter(
    (p) => dayDiff(today, p.date) < 30 && !p.canonicalTo && LANGS.some((l) => l !== p.lang && !slugs[l].has(p.slug)),
  );
  const ideas = loadIdeas(today);
  return { per, scheduled, unpaired, ideas, open: ideas.filter((i) => i.status === 'idea'), reddit: redditDue(today) };
}

// ---------------------------------------------------------------- formatting
const n = (x) => (x ?? 0).toLocaleString('en-US');
function delta(cur, prev) {
  if (!prev) return cur ? ' (mới)' : '';
  const pct = Math.round(((cur - prev) / prev) * 100);
  return ` (${pct >= 0 ? '+' : ''}${pct}%)`;
}
const clip = (s, max = 60) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
// Values come from visitors' URLs/referrers: keep them from pinging or formatting in Discord.
const safe = (s, max) =>
  clip(String(s ?? '—').replace(/[<>@#\[\]()]/g, '').replace(/\s+/g, ' '), max).replace(/[\\`*_~|]/g, '\\$&');
const WIN_LABEL = { 1: 'Hôm qua', 7: '7 ngày', 28: '28 ngày' };
// Server-written alert text holds visitor-supplied names (sources, paths, error messages): no pings or formatting.
const plain = (s) => String(s ?? '').replace(/[<>@#]/g, '').replace(/[\\`*_~|]/g, '\\$&');

function alerts(data, cad, google = {}) {
  const out = [];
  const low = google.gsc?.lowCtr ?? [];
  if (low.length)
    out.push(
      `🟡 ${low.length} cặp trang + truy vấn CTR thấp (≥ ${LOW_CTR.minImpressions} lượt hiện, vị trí ≤ ${LOW_CTR.maxPosition}, CTR < ${LOW_CTR.maxCtr * 100}%): nên sửa title/description, xem mục Google Search.`,
    );
  const worst = Math.max(...LANGS.map((l) => cad.per[l].days ?? Infinity));
  if (worst > ALARM_DAYS)
    out.push(`🔴 Đã ${worst === Infinity ? 'rất lâu' : `${worst} ngày`} chưa có bài mới ở ít nhất một ngôn ngữ. Cần lên bài tuần này.`);
  else if (worst > NUDGE_DAYS) out.push(`🟠 ${worst} ngày chưa có bài mới ở ít nhất một ngôn ngữ (ngưỡng ${NUDGE_DAYS}).`);
  if (!cad.scheduled.length && worst > NUDGE_DAYS / 2) out.push('🟡 Chưa có bài nào lên lịch sẵn.');
  if (worst > NUDGE_DAYS && cad.open.length)
    out.push(`💡 Viết tiếp: ${cad.open.slice(0, IDEAS_SHOWN).map((i) => `\`${i.id}\``).join(', ')} (\`node scripts/new-devlog.mjs --idea <id>\`).`);
  // One subreddit a day (in channels.ts order); the rest wait for the next brief.
  if (cad.reddit.length) {
    const [{ sub, post }] = cad.reddit;
    const more = cad.reddit.length > 1 ? ` Còn ${cad.reddit.length - 1} subreddit khác đến lượt, để ngày sau.` : '';
    out.push(`💡 Hôm nay đăng r/${sub.name}: \`${post.slug}\` (\`node scripts/distribution-pack.mjs ${post.slug}\`), xong thì cập nhật \`lastPosted\`.${more}`);
  }
  const urgent = (cad.refresh ?? []).filter((r) => r.urgent).length;
  if (urgent) out.push(`🟡 ${urgent} bài cũ đang giảm traffic hoặc CTR thấp: xem mục Làm mới bài cũ.`);
  if (cad.open.length < IDEAS_MIN) out.push(`🟡 Hàng đợi ý tưởng chỉ còn ${cad.open.length} (nên ≥ ${IDEAS_MIN}): thêm vào \`src/data/content-ideas.ts\`.`);
  for (const p of cad.unpaired) out.push(`🟡 Bài "${safe(p.title)}" (${p.lang}) chưa có bản ${p.lang === 'vi' ? 'EN' : 'VI'}.`);
  if (!data) return out;

  const w1 = data.windows.find((w) => w.days === 1);
  const w7 = data.windows.find((w) => w.days === 7);
  if (w1 && w1.visits === 0) out.push('🔴 Hôm qua không ghi nhận lượt vào nào: kiểm tra TrafficBeacon / `/api/track`.');
  if (w7 && w7.prev_visits >= DROP_MIN_PREV && w7.visits <= w7.prev_visits * (1 - DROP_SHARE))
    out.push(`🟠 Lượt vào 7 ngày giảm ${Math.round((1 - w7.visits / w7.prev_visits) * 100)}% so với 7 ngày trước.`);
  // Unusual traffic, new sources, surges, new JS errors, broken links: rules in server/src/traffic.js (ALERT_RULES).
  for (const a of data.traffic_alerts ?? []) out.push(`${a.icon} ${plain(a.text)}`);
  const failed = data.outreach.filter((r) => r.failed > 0);
  if (failed.length) out.push(`🟠 Campaign gửi lỗi: ${failed.map((r) => `${r.campaign} (${r.failed})`).join(', ')}.`);
  for (const ch of data.channels)
    if (ch.visitors >= DEAD_CHANNEL_MIN && ch.players === 0)
      out.push(`🟡 Nguồn ${safe(ch.source)}: ${ch.visitors} người vào trong 28 ngày nhưng không ai chơi game.`);
  return out;
}

const pct = (x) => `${(x * 100).toFixed(1)}%`;
const pos = (x) => (x == null ? '—' : x.toFixed(1));
const path = (u) => safe(String(u).replace(/^https?:\/\/[^/]+/, '') || '/');

function renderGoogle(L, google) {
  const { gsc, ga, errors } = google;
  if (!googleConfigured()) {
    L.push('', '## Google', '- Search Console / GA4 chưa cấu hình (`GOOGLE_SERVICE_ACCOUNT_JSON`).');
    return;
  }
  if (gsc) {
    const t = gsc.totals;
    L.push('', `## Google Search (${gsc.start} → ${gsc.end})`);
    L.push(
      `- ${n(t.clicks)} click${delta(t.clicks, gsc.prev.clicks)} · ${n(t.impressions)} lượt hiện${delta(t.impressions, gsc.prev.impressions)} · ` +
        `CTR ${pct(t.ctr)} (trước ${pct(gsc.prev.ctr)}) · vị trí TB ${pos(t.position)} (trước ${pos(gsc.prev.position)})`,
    );
    if (gsc.queries.length) {
      L.push('- **Top truy vấn:**');
      L.push(...gsc.queries.map((r) => `  - ${safe(r.query)}: ${n(r.clicks)} click / ${n(r.impressions)} hiện, CTR ${pct(r.ctr)}, vị trí ${pos(r.position)}`));
    }
    if (gsc.pages.length) {
      L.push('- **Top trang:**');
      L.push(...gsc.pages.map((r) => `  - ${path(r.page)}: ${n(r.clicks)} click / ${n(r.impressions)} hiện, CTR ${pct(r.ctr)}, vị trí ${pos(r.position)}`));
    }
    // M2.4: queries with impressions and no post answering them
    const gaps = searchGaps(gsc.pairs);
    if (gaps.length) {
      L.push('- **Ý tưởng từ truy vấn** (chưa có bài phù hợp; thêm bằng `node scripts/ideas.mjs add-search "<truy vấn>"`):');
      L.push(
        ...gaps
          .slice(0, SEARCH_IDEAS_SHOWN)
          .map((g) => `  - "${safe(g.query)}": ${n(g.impressions)} hiện, vị trí ${pos(g.position)}${g.page ? ` (${path(g.page)})` : ''}`),
      );
    }
    if (gsc.lowCtr.length) {
      L.push('- **CTR thấp** (ứng viên sửa title/description):');
      L.push(...gsc.lowCtr.map((r) => `  - ${path(r.page)} · "${safe(r.query)}": ${n(r.impressions)} hiện, CTR ${pct(r.ctr)}, vị trí ${pos(r.position)}`));
    }
    // seo-task.md P5 (S5.1–S5.3)
    const f = gsc.focus;
    L.push('', `## SEO ${SEO_FOCUS.name}`);
    L.push(
      `- Trang game: ${n(f.totals.clicks)} click${delta(f.totals.clicks, f.prev.clicks)} · ${n(f.totals.impressions)} lượt hiện${delta(f.totals.impressions, f.prev.impressions)} · ` +
        `CTR ${pct(f.totals.ctr)} · vị trí TB ${pos(f.totals.position)} (trước ${pos(f.prev.position)})`,
    );
    if (f.queries.length) {
      L.push(`- **Truy vấn chứa "${SEO_FOCUS.query}":**`);
      L.push(...f.queries.map((r) => `  - ${safe(r.query)}: vị trí ${pos(r.position)}, ${n(r.impressions)} hiện, ${n(r.clicks)} click`));
    } else L.push(`- Chưa có truy vấn nào chứa "${SEO_FOCUS.query}".`);
    if (f.near.length) {
      L.push(`- **Sát top (vị trí ${SEO_FOCUS.near.min}–${SEO_FOCUS.near.max}), nên thêm H2/đoạn:**`);
      L.push(...f.near.map((r) => `  - "${safe(r.query)}": vị trí ${pos(r.position)}, ${n(r.impressions)} hiện`));
    }
  }
  if (ga) {
    L.push('', '## GA4 (28 ngày, so với 28 ngày trước)');
    L.push(`- ${GA4_EVENTS.map((e) => `${safe(e)} ${n(ga.events[e].count)}${delta(ga.events[e].count, ga.events[e].prev)}`).join(' · ')}`);
    if (ga.playSources.length) {
      L.push(`- **${safe("game_play")} theo nguồn:** ${ga.playSources.map((r) => `${safe(r.source)} ${n(r.count)}`).join(' · ')}`);
    }
    if (ga.landings.length) {
      L.push('- **Theo trang vào đầu tiên:**');
      L.push(
        ...ga.landings.map(
          (r) => `  - ${path(r.landing)}: ${Object.entries(r.byEvent).sort((a, b) => b[1] - a[1]).map(([e, c]) => `${safe(e)} ${n(c)}`).join(', ')}`,
        ),
      );
    }
  } else if (!errors.ga && !process.env.GA4_PROPERTY_ID) L.push('', '## GA4', '- Chưa đặt `GA4_PROPERTY_ID`.');
}

function render(data, cad, today, error, google = { errors: {} }) {
  const L = [];
  L.push(`# Goriant brief ${today}`);

  const al = alerts(data, cad, google);
  if (error) al.unshift(`🔴 Không đọc được API (${safe(error, 120)}): brief rút gọn, chỉ có phần blog.`);
  for (const [what, msg] of Object.entries(google.errors)) al.unshift(`🔴 Không đọc được ${what} (${safe(msg, 160)}).`);
  L.push('', '## Cần chú ý');
  L.push(...(al.length ? al.map((a) => `- ${a}`) : ['- Không có gì bất thường.']));

  if (data) {
    L.push('', '## Tổng quan');
    for (const w of data.windows)
      L.push(
        `- **${WIN_LABEL[w.days]}:** ${n(w.visits)} lượt vào${delta(w.visits, w.prev_visits)} · ` +
          `${n(w.visitors)} người${delta(w.visitors, w.prev_visitors)} · ` +
          `${n(w.plays)} lượt chơi${delta(w.plays, w.prev_plays)} · ` +
          `${n(w.signups)} tài khoản mới${delta(w.signups, w.prev_signups)} · ` +
          `${n(w.subscribers)} email đăng ký${delta(w.subscribers, w.prev_subscribers)}`,
      );
    L.push(`- Tổng: ${n(data.totals.users)} tài khoản, ${n(data.totals.subscribers)} người nhận email.`);

    L.push('', '## Nguồn traffic (7 ngày, so với 7 ngày trước)');
    L.push(...(data.sources.length ? data.sources.map((r) => `- ${safe(r.source)} / ${safe(r.medium)}: ${n(r.visits)}${delta(r.visits, r.prev_visits)}`) : ['- Chưa có.']));

    L.push('', '## Trang được vào đầu tiên (7 ngày)');
    L.push(...(data.landings.length ? data.landings.map((r) => `- ${safe(r.landing)}: ${n(r.visits)}${delta(r.visits, r.prev_visits)}`) : ['- Chưa có.']));

    if (data.campaigns.length) {
      L.push('', '## Link có UTM campaign (7 ngày)');
      L.push(...data.campaigns.map((r) => `- ${safe(r.campaign)} (${safe(r.source)}): ${n(r.visits)}${delta(r.visits, r.prev_visits)}`));
    }

    L.push('', '## Kênh → lượt chơi (28 ngày)');
    L.push(
      ...(data.channels.length
        ? data.channels.map((r) => `- ${safe(r.source)}: ${n(r.visitors)} người vào, ${n(r.players)} chơi game (${r.visitors ? Math.round((r.players / r.visitors) * 100) : 0}%)`)
        : ['- Chưa có.']),
    );

    if (data.posts) {
      L.push('', '## Bài → lượt chơi / đăng ký (28 ngày)');
      L.push(
        ...(data.posts.length
          ? data.posts.map(
              (r) => `- ${safe(r.post)}: ${n(r.players)} người chơi (${n(r.embed_plays)} từ khung trong bài), ${n(r.signups)} tài khoản mới`,
            )
          : ['- Chưa có lượt chơi nào bắt đầu từ bài blog.']),
      );
    }

    if (data.errors) {
      const e = data.errors;
      L.push('', `## Lỗi (${e.days} ngày)`);
      L.push(`- ${n(e.sessions_with_error)} / ${n(e.sessions)} phiên gặp lỗi JavaScript.`);
      if (e.js.length) {
        L.push('- **Lỗi JavaScript:**');
        L.push(...e.js.map((r) => `  - ${safe(r.message, 100)}: ${n(r.n)} lần, ${n(r.sessions)} phiên${r.page ? ` (${safe(r.page)})` : ''}`));
      }
      if (e.not_found.length) {
        L.push('- **Trang 404:**');
        L.push(...e.not_found.map((r) => `  - ${safe(r.path)}: ${n(r.hits)} lần${r.internal_from.length ? `, link từ ${r.internal_from.map((x) => safe(x)).join(', ')}` : ''}`));
      }
      if (!e.js.length && !e.not_found.length) L.push('- Không có lỗi nào được ghi.');
    }

    L.push('', '## Game (7 ngày)');
    L.push(...(data.games.length ? data.games.map((r) => `- ${safe(r.game_id)}: ${n(r.plays)} lượt chơi${delta(r.plays, r.prev_plays)}`) : ['- Chưa có lượt chơi.']));

    L.push('', '## Marketing chủ động (7 ngày)');
    L.push(
      ...(data.outreach.length
        ? data.outreach.map((r) => `- ${r.campaign}: gửi ${r.sent}, holdout ${r.holdout}${r.failed ? `, lỗi ${r.failed}` : ''}`)
        : ['- Không gửi gì.']),
    );
    const nudgeLines = Object.entries(data.nudges).map(
      ([id, a]) => `- nudge ${safe(id)}: hiện ${a.shown ?? 0}, bấm ${a.click ?? 0}, tắt ${a.dismiss ?? 0}`,
    );
    L.push(...nudgeLines);
    L.push(`- Push: ${n(data.push.players)} người / ${n(data.push.browsers)} trình duyệt đã bật.`);
    if (data.lifecycle.length) L.push(`- Vòng đời: ${data.lifecycle.map((r) => `${r.lifecycle} ${r.n}`).join(', ')}.`);
  }

  renderGoogle(L, google);

  L.push('', '## Blog');
  for (const lang of LANGS) {
    const c = cad.per[lang];
    L.push(
      `- ${lang.toUpperCase()}: ${c.last ? `bài cuối "${safe(c.last.title)}" (${c.last.date}, ${c.days} ngày trước)` : 'chưa có bài'}, ${c.last30} bài trong 30 ngày.`,
    );
  }
  L.push(
    cad.scheduled.length
      ? `- Đã lên lịch: ${cad.scheduled.map((p) => `${p.date} ${p.lang} "${safe(p.title, 40)}"`).join('; ')}.`
      : '- Chưa có bài lên lịch.',
  );
  const count = (st) => cad.ideas.filter((i) => i.status === st).length;
  L.push(
    `- Hàng đợi ý tưởng: ${cad.open.length} chưa viết, ${count('draft')} nháp, ${count('scheduled')} đã lên lịch, ${count('published')} đã đăng.`,
    ...cad.open.slice(0, IDEAS_SHOWN).map((i) => `  - \`${i.id}\` ${safe(i.title, 60)} (${i.source})`),
  );
  // M2.5: only with traffic data (the API), so a failed API call does not look like "nothing to refresh".
  if (cad.refresh?.length) {
    L.push('', '## Làm mới bài cũ');
    for (const r of cad.refresh.slice(0, REFRESH_SHOWN))
      L.push(`- \`${r.slug}\`: ${r.reasons.join('; ')}.`, ...r.fixes.map((f) => `  - ${f}`));
    if (cad.refresh.length > REFRESH_SHOWN) L.push(`- Còn ${cad.refresh.length - REFRESH_SHOWN} bài khác.`);
  }
  return L.join('\n');
}

// ---------------------------------------------------------------- send
function chunks(text) {
  const out = [];
  let cur = '';
  for (const line of text.split('\n')) {
    const piece = line.length > DISCORD_MAX ? `${line.slice(0, DISCORD_MAX - 1)}…` : line;
    if (cur && cur.length + piece.length + 1 > DISCORD_MAX) {
      out.push(cur);
      cur = '';
    }
    cur = cur ? `${cur}\n${piece}` : piece;
  }
  if (cur) out.push(cur);
  return out;
}

async function sendDiscord(text) {
  for (const content of chunks(text)) {
    const res = await fetch(`${WEBHOOK}?wait=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
    });
    if (!res.ok) throw new Error(`Discord ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
}

// Email through the API (Resend on the server). Returns the number of recipients; throws with the HTTP status.
async function sendEmail(text, alertCount) {
  const date = /^# .*?(\d{4}-\d{2}-\d{2})/.exec(text)?.[1] ?? todayVN();
  const subject = `Goriant brief ${date}${alertCount ? ` · ${alertCount} cần chú ý` : ''}`;
  const res = await fetch(`${API}/api/admin/brief/email`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ subject, markdown: text }),
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(`email HTTP ${res.status} ${json.error ?? ''}`.trim()), { status: res.status });
  return json.emailed;
}

async function fetchBrief() {
  if (!TOKEN) throw new Error('BRIEF_TOKEN chưa đặt');
  const res = await fetch(`${API}/api/admin/brief`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function main() {
  const today = todayVN();
  const cad = cadence(await readPosts(), today);
  let data = null;
  let error = null;
  const settle = (p) => p.then((v) => [v, null], (e) => [null, e.message || String(e)]);
  const [[d, apiErr], [gsc, gscErr], [ga, gaErr]] = await Promise.all([settle(fetchBrief()), settle(searchConsole()), settle(ga4())]);
  data = d;
  error = apiErr;
  const google = { gsc, ga, errors: { ...(gscErr && { 'Search Console': gscErr }), ...(gaErr && { GA4: gaErr }) } };
  if (data?.blog_traffic) cad.refresh = refreshCandidates(data.blog_traffic, gsc?.lowCtr ?? [], today);
  const text = render(data, cad, today, error, google);
  const alertCount = alerts(data, cad, google).length;
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);

  // A secret that was never set is setup still to do, not a failure: warn and stay green so the daily
  // cron does not go red until the owner configures it. Errors from a configured service still fail.
  const warn = (msg) => console.log(process.env.GITHUB_ACTIONS ? `::warning title=Marketing brief::${msg}` : `warning: ${msg}`);
  let delivered = 0;
  if (DRY) {
    console.log('\n(dry run: not sent)');
  } else {
    if (TOKEN) {
      try {
        console.log(`\nemailed to ${await sendEmail(text, alertCount)} recipient(s)`);
        delivered++;
      } catch (err) {
        // 503 = the server has no email provider or recipient yet: setup, not a failure.
        if (err.status === 503) warn(`email not sent: ${err.message}`);
        else {
          console.error(`email failed: ${err.message}`);
          process.exitCode = 1;
        }
      }
    }
    if (WEBHOOK) {
      await sendDiscord(text);
      console.log('sent to Discord');
      delivered++;
    }
    if (!delivered && !process.exitCode) warn('the brief was not sent anywhere: email needs BRIEF_TOKEN and email on the server; or set DISCORD_BRIEF_WEBHOOK.');
  }
  if (error && !TOKEN) {
    warn('BRIEF_TOKEN is not set: the brief has the blog section only.');
  } else if (error) {
    console.error(`brief API failed: ${error}`);
    process.exitCode = 1;
  }
  for (const [what, msg] of Object.entries(google.errors)) {
    console.error(`${what} failed: ${msg}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
