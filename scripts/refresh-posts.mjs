// Growth Engine M2.5: old posts worth refreshing, for the daily brief. Fixed rules, no AI.
//
// A post is "old" when its updatedDate (or date) is at least OLD_DAYS ago. It is suggested when:
//   - drop:    visits that started on it fell by ≥ 50% (BLOG_DAYS vs the BLOG_DAYS before, at least DROP_MIN before)
//   - low CTR: Search Console lists it with a low click-through rate (when Google is configured)
//   - read:    it still brings STILL_READ_MIN+ visits but has no link to its game or to newer posts of its series
// Each suggestion says what to do: link the game page, link the newest post of the series, rewrite title /
// description, update the content and set `updatedDate`.
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { games } from '../src/data/games.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DAY = 86_400_000;
export const OLD_DAYS = 180;
const DROP_SHARE = 0.5;
const DROP_MIN = 6;
const STILL_READ_MIN = 5;
export const REFRESH_SHOWN = 3;

const field = (fm, k) => new RegExp(`^${k}:\\s*(.*)$`, 'm').exec(fm)?.[1]?.trim().replace(/^(['"])(.*)\1$/, '$2');

// Listed, published posts per slug: the English file first (links are checked there), else the Vietnamese one.
function readPosts(today) {
  const bySlug = new Map();
  for (const lang of ['en', 'vi']) {
    const dir = join(ROOT, 'src', 'content', `blog-${lang}`);
    for (const file of readdirSync(dir).filter((f) => /\.mdx?$/.test(f))) {
      const slug = file.replace(/\.mdx?$/, '');
      if (bySlug.has(slug)) continue;
      const text = readFileSync(join(dir, file), 'utf8');
      const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
      const date = /^\d{4}-\d{2}-\d{2}/.exec(field(fm, 'date') ?? '')?.[0];
      if (!date || date > today || field(fm, 'draft') === 'true' || field(fm, 'unlisted') === 'true') continue;
      const updated = /^\d{4}-\d{2}-\d{2}/.exec(field(fm, 'updatedDate') ?? '')?.[0];
      const links = new Set(
        [...text.matchAll(/(?:https?:\/\/(?:www\.)?goriant\.com)?\/(?:en|vi)\/(blog|games)\/([a-z0-9-]+)/g)].map((m) => `${m[1]}/${m[2]}`),
      );
      bySlug.set(slug, { slug, lang, title: field(fm, 'title') ?? slug, date, fresh: updated ?? date, game: field(fm, 'game'), series: field(fm, 'series'), links });
    }
  }
  return [...bySlug.values()];
}

/**
 * blogTraffic: { days, posts: [{ slug, visits, prev_visits }] } from GET /api/admin/brief (or null).
 * lowCtr: [{ page, query, ... }] from Search Console (or []).
 * → [{ slug, title, lang, reasons: string[], fixes: string[], urgent: boolean, visits }] best first.
 */
export function refreshCandidates(blogTraffic, lowCtr = [], today) {
  const posts = readPosts(today);
  const traffic = new Map((blogTraffic?.posts ?? []).map((t) => [t.slug, t]));
  const days = blogTraffic?.days ?? 60;
  const out = [];
  for (const p of posts) {
    if (Date.parse(today) - Date.parse(p.fresh) < OLD_DAYS * DAY) continue;
    const t = traffic.get(p.slug) ?? { visits: 0, prev_visits: 0 };
    const game = p.game && games.find((g) => g.devlog?.key === p.game);
    const fixes = [];
    if (game && game.hasPage !== false && !p.links.has(`games/${game.slug}`)) fixes.push(`thêm link tới game /${p.lang}/games/${game.slug}/`);
    const key = p.series ? 'series' : p.game ? 'game' : null;
    if (key) {
      const newer = posts.filter((q) => q !== p && q[key] === p[key] && q.date > p.date).sort((a, b) => b.date.localeCompare(a.date));
      if (newer.length && !newer.some((q) => p.links.has(`blog/${q.slug}`))) fixes.push(`thêm link tới bài mới nhất /${p.lang}/blog/${newer[0].slug}/`);
    }
    const reasons = [];
    let urgent = false;
    if (t.prev_visits >= DROP_MIN && t.visits <= t.prev_visits * (1 - DROP_SHARE)) {
      reasons.push(`lượt vào ${days} ngày giảm ${t.prev_visits} → ${t.visits}`);
      fixes.push('cập nhật nội dung rồi đặt `updatedDate`');
      urgent = true;
    }
    const ctr = lowCtr.find((r) => String(r.page).includes(`/blog/${p.slug}/`));
    if (ctr) {
      reasons.push(`CTR thấp (${(ctr.ctr * 100).toFixed(1)}%) cho truy vấn "${ctr.query}"`);
      fixes.push('viết lại title / description cho truy vấn đó');
      urgent = true;
    }
    if (!urgent && t.visits >= STILL_READ_MIN && fixes.length) reasons.push(`vẫn có ${t.visits} lượt vào / ${days} ngày`);
    if (reasons.length) out.push({ slug: p.slug, title: p.title, lang: p.lang, reasons, fixes, urgent, visits: t.visits });
  }
  return out.sort((a, b) => b.urgent - a.urgent || b.visits - a.visits);
}
