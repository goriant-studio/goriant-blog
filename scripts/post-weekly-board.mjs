// Weekly leaderboard broadcast (proactive marketing phase C): every Monday, this month's top 3 per game to the
// Discord devlog channel, the Facebook Page and X. In the first week of a month it also crowns last month's champions.
//
//   node scripts/post-weekly-board.mjs            post (skips a channel whose secrets are missing)
//   node scripts/post-weekly-board.mjs --dry-run  print the messages only
//
// Env: LEADERBOARD_API (default https://api.goriant.com), DISCORD_WEBHOOK_URL, FB_PAGE_ID, FB_PAGE_TOKEN,
// FB_POST_LANG ("vi" default, or "en"), ANNOUNCE_TOKEN (X goes through the API, which holds the X account's tokens and
// posts once per ISO week), X_POST_LANG ("en" default, or "vi"). Run by .github/workflows/weekly-board.yml.
// Only public data: the same names and scores the site's leaderboards show.
const DRY = process.argv.includes('--dry-run');
const API = (process.env.LEADERBOARD_API || 'https://api.goriant.com').replace(/\/$/, '');
const SITE = 'https://goriant.com';
const LANG = process.env.FB_POST_LANG === 'en' ? 'en' : 'vi';
const GRAPH = `https://graph.facebook.com/${process.env.FB_GRAPH_VERSION || 'v23.0'}`;
const MIN_PLAYERS = 2; // a board of one is not news
const CHAMPION_MIN_PLAYERS = 3; // same rule as server/src/seasons.js

const GAME_NAMES = { Snake3D: 'Snake 3D', JuiceFruite: 'Juice Fruit', Maze: 'Maze Escape', NeonSurvivor: 'Neon Survivor' };
const MEDALS = ['🥇', '🥈', '🥉'];

/** ISO week "YYYY-Www" (UTC), used as utm_content and as the Facebook duplicate marker. */
const isoWeek = (d = new Date()) => {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const year = t.getUTCFullYear();
  const week = Math.ceil(((t - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
};
const previousSeason = (season) => {
  const [y, m] = season.split('-').map(Number);
  return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
};
const monthLabel = (season, lang) => {
  const [y, m] = season.split('-').map(Number);
  return lang === 'vi' ? `tháng ${m}/${y}` : new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
};
// Player names are user input: no markdown, no mentions, one line, short.
const clean = (s) => String(s ?? 'Player').replace(/[\r\n]+/g, ' ').replace(/[*_~`|>@#]/g, '').trim().slice(0, 40) || 'Player';
const fmt = (n) => Number(n).toLocaleString('en-US');

const getJson = async (path) => {
  const res = await fetch(API + path, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
};

async function main() {
  const board = await getJson('/api/leaderboard?season=current&limit=3');
  const games = board.games.filter((g) => g.players >= MIN_PLAYERS && g.top.length);
  const now = new Date();
  let champions = [];
  if (now.getUTCDate() <= 7) {
    const prev = previousSeason(board.season);
    const last = await getJson(`/api/leaderboard?season=${prev}&limit=1`);
    champions = last.games.filter((g) => g.players >= CHAMPION_MIN_PLAYERS && g.top[0]).map((g) => ({ ...g, season: prev }));
  }
  if (!games.length && !champions.length) {
    console.log('no leaderboard with 2+ players this month; nothing to post');
    return 0;
  }

  const week = isoWeek(now);
  const link = (source, lang) =>
    `${SITE}/${lang}/games/?utm_source=${source}&utm_medium=social&utm_campaign=weekly_board&utm_content=${week}`;

  const lines = (lang) => {
    const vi = lang === 'vi';
    const out = [];
    for (const g of games) {
      const top = g.top.map((p, i) => `${MEDALS[i] ?? `${i + 1}.`} ${clean(p.name)} ${fmt(p.score)}`).join(' · ');
      out.push(`${GAME_NAMES[g.game_id] ?? g.game_id} (${g.players} ${vi ? 'người chơi' : 'players'}): ${top}`);
    }
    if (champions.length) {
      out.push('');
      for (const g of champions) {
        out.push(`👑 ${vi ? 'Vô địch' : 'Champion of'} ${monthLabel(g.season, lang)}: ${GAME_NAMES[g.game_id] ?? g.game_id}, ${clean(g.top[0].name)} (${fmt(g.top[0].score)})`);
      }
    }
    return out;
  };
  const title = (lang) =>
    lang === 'vi' ? `🏆 BXH ${monthLabel(board.season, lang)}: cập nhật tuần` : `🏆 ${monthLabel(board.season, lang)} leaderboard: weekly update`;
  const outro = (lang) => (lang === 'vi' ? 'Tuần sau ai lên top? Chơi miễn phí trên trình duyệt 👉' : 'Who takes the top next week? Free to play in your browser 👉');

  let failed = 0;

  // ---- Discord
  const WEBHOOK = process.env.DISCORD_WEBHOOK_URL;
  const discordBody = {
    username: 'Goriant Leaderboard',
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: title('vi').slice(0, 256),
        url: link('discord', 'vi'),
        description: [...lines('vi'), '', `${outro('vi')} ${link('discord', 'vi')}`, `🇬🇧 ${link('discord', 'en')}`].join('\n').slice(0, 4000),
        color: 0xa600f4,
      },
    ],
  };
  if (DRY) {
    console.log('--- Discord\n' + JSON.stringify(discordBody, null, 2));
  } else if (!WEBHOOK) {
    console.log('DISCORD_WEBHOOK_URL not set; skipping Discord');
  } else if (!/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(WEBHOOK)) {
    console.log('DISCORD_WEBHOOK_URL is not a Discord webhook URL; skipping');
    failed++;
  } else {
    const res = await fetch(`${WEBHOOK}?wait=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(discordBody),
    });
    console.log(`Discord: HTTP ${res.status}`);
    if (!res.ok) failed++;
  }

  // ---- Facebook Page
  const PAGE_ID = process.env.FB_PAGE_ID;
  const TOKEN = process.env.FB_PAGE_TOKEN;
  const fbLink = link('facebook', LANG);
  const fbMessage = [title(LANG), '', ...lines(LANG), '', `${outro(LANG)} ${fbLink}`, '', '#goriant #indiegame #leaderboard'].join('\n');
  if (DRY) {
    console.log('--- Facebook\n' + fbMessage);
  } else if (!PAGE_ID || !TOKEN) {
    console.log('FB_PAGE_ID / FB_PAGE_TOKEN not set; skipping Facebook');
  } else {
    const graph = async (path, init) => {
      const res = await fetch(`${GRAPH}/${path}`, init);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`HTTP ${res.status} ${JSON.stringify(json.error ?? json)}`);
      return json;
    };
    try {
      // One post per ISO week: a re-run (manual dispatch) never posts twice.
      const recent = await graph(`${PAGE_ID}/posts?fields=message&limit=25&access_token=${encodeURIComponent(TOKEN)}`);
      if (recent.data?.some((p) => p.message?.includes(`utm_content=${week}`) && p.message.includes('weekly_board'))) {
        console.log(`Facebook: ${week} already posted; skipping`);
      } else {
        const { id } = await graph(`${PAGE_ID}/feed`, {
          method: 'POST',
          body: new URLSearchParams({ message: fbMessage, link: fbLink, access_token: TOKEN }),
        });
        console.log(`Facebook: posted ${id}`);
      }
    } catch (err) {
      console.log(`Facebook: ${err.message}`);
      failed++;
    }
  }
  // ---- X (through the API: it owns the X tokens and posts once per key, so a re-run never posts twice)
  const xLang = process.env.X_POST_LANG === 'vi' ? 'vi' : 'en';
  const xMessage = xText(title(xLang), xLines(games, champions, xLang), outro(xLang), link('x', xLang));
  if (DRY) {
    console.log(`--- X (${xWeight(xMessage)}/280)\n${xMessage}`);
  } else if (!process.env.ANNOUNCE_TOKEN) {
    console.log('ANNOUNCE_TOKEN not set; skipping X');
  } else {
    const res = await fetch(`${API}/api/admin/x/post`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.ANNOUNCE_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: `weekly_board:${week}`, text: xMessage }),
      signal: AbortSignal.timeout(60_000),
    });
    const json = await res.json().catch(() => ({}));
    if (res.status === 409 || res.status === 503) console.log(`X: skipped (${json.error ?? res.status})`);
    else if (!res.ok) {
      console.log(`X: HTTP ${res.status} ${json.error ?? ''}`);
      failed++;
    } else console.log(json.skipped ? `X: ${week} already posted; skipping` : `X: posted https://x.com/i/status/${json.id}`);
  }
  return failed ? 1 : 0;
}

// X counts a link as 23 and most letters as 1, but emoji and CJK as 2; a post must weigh ≤ 280.
const X_MAX = 280;
const xWeight = (text) =>
  [...text.replace(/https?:\/\/\S+/g, 'x'.repeat(23))].reduce((n, ch) => {
    const cp = ch.codePointAt(0);
    const light = cp <= 4351 || (cp >= 8192 && cp <= 8205) || (cp >= 8208 && cp <= 8223) || (cp >= 8242 && cp <= 8247);
    return n + (light ? 1 : 2);
  }, 0);
/** Board lines for X: top 3 per game; if that is too long, the winner only. */
const xLines = (games, champions, lang) => {
  const vi = lang === 'vi';
  const champs = champions.map((g) => `👑 ${GAME_NAMES[g.game_id] ?? g.game_id}: ${clean(g.top[0].name)}`);
  const full = games.map((g) => `${GAME_NAMES[g.game_id] ?? g.game_id}: ${g.top.map((p, i) => `${MEDALS[i] ?? `${i + 1}.`} ${clean(p.name)}`).join(' ')}`);
  const short = games.map((g) => `${GAME_NAMES[g.game_id] ?? g.game_id}: 🥇 ${clean(g.top[0].name)} ${fmt(g.top[0].score)}`);
  return [full, short].map((l) => [...l, ...(champs.length ? [vi ? 'Vô địch tháng trước:' : 'Last month:', ...champs] : [])]);
};
/** What fits: every game's top 3, else every game's winner, else as many winners as fit. Always title + outro + link. */
const xText = (head, [full, short], outro, url) => {
  const build = (lines) => [head, '', ...lines, '', `${outro} ${url}`].join('\n');
  if (xWeight(build(full)) <= X_MAX) return build(full);
  for (let n = short.length; n >= 0; n--) {
    const text = build(short.slice(0, n));
    if (xWeight(text) <= X_MAX) return text;
  }
  return `${head}\n\n${url}`;
};

process.exitCode = await main();
