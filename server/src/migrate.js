// Creates/updates Better Auth tables, then the app's own tables. Safe to re-run.
import { getMigrations } from 'better-auth/db/migration';
import { auth } from './auth.js';
import { pool } from './db.js';

const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
if (toBeCreated.length || toBeAdded.length) {
  console.log('better-auth: creating', toBeCreated.map((t) => t.table), 'altering', toBeAdded.map((t) => t.table));
  await runMigrations();
} else {
  console.log('better-auth: schema up to date');
}

await pool.query(`
  create table if not exists game_saves (
    user_id    text        not null references "user"(id) on delete cascade,
    game_id    text        not null,
    data       jsonb       not null,
    version    integer     not null default 1,
    updated_at timestamptz not null default now(),
    primary key (user_id, game_id)
  );
`);
console.log('game_saves: ok');

// Leaderboard: one best score per player per game.
await pool.query(`
  create table if not exists game_scores (
    user_id    text        not null references "user"(id) on delete cascade,
    game_id    text        not null,
    score      bigint      not null,
    updated_at timestamptz not null default now(),
    primary key (user_id, game_id)
  );
  create index if not exists game_scores_rank on game_scores (game_id, score desc, updated_at asc);
`);
// Backfill from Snake3D cloud saves ({ best }) made before the leaderboard existed.
await pool.query(`
  insert into game_scores (user_id, game_id, score, updated_at)
  select user_id, game_id, (data->>'best')::bigint, updated_at
  from game_saves
  where game_id = 'Snake3D' and data->>'best' ~ '^[0-9]{1,12}$' and (data->>'best')::bigint > 0
  on conflict (user_id, game_id) do update set score = greatest(game_scores.score, excluded.score);
`);
console.log('game_scores: ok');

// Comments: top-level (parent_id null) or one-level replies; reports auto-hide via the API.
await pool.query(`
  create table if not exists comments (
    id         uuid        primary key default gen_random_uuid(),
    target     text        not null check (char_length(target) between 1 and 200),
    user_id    text        not null references "user"(id) on delete cascade,
    parent_id  uuid        references comments(id) on delete cascade,
    body       text        not null check (char_length(body) between 1 and 2000),
    status     text        not null default 'visible' check (status in ('visible', 'hidden')),
    created_at timestamptz not null default now(),
    edited_at  timestamptz
  );
  create index if not exists comments_target_idx on comments (target, created_at desc, id desc) where parent_id is null;
  create index if not exists comments_parent_idx on comments (parent_id, created_at, id);
  create index if not exists comments_user_recent_idx on comments (user_id, created_at);

  create table if not exists comment_reports (
    comment_id uuid        not null references comments(id) on delete cascade,
    user_id    text        not null references "user"(id) on delete cascade,
    reason     text,
    created_at timestamptz not null default now(),
    primary key (comment_id, user_id)
  );
`);
console.log('comments: ok');

// Plays: one row per visitor per game per day (visitor = "u:<userId>" or a salted hash for guests).
// Likes, achievements, notifications, follows and devlog announcements.
await pool.query(`
  create table if not exists game_plays (
    game_id    text        not null,
    visitor    text        not null,
    day        date        not null default current_date,
    user_id    text        references "user"(id) on delete set null,
    created_at timestamptz not null default now(),
    primary key (game_id, visitor, day)
  );
  create index if not exists game_plays_day_idx on game_plays (game_id, day);
  create index if not exists game_plays_user_idx on game_plays (user_id, created_at desc) where user_id is not null;

  create table if not exists game_likes (
    user_id    text        not null references "user"(id) on delete cascade,
    game_id    text        not null,
    created_at timestamptz not null default now(),
    primary key (user_id, game_id)
  );
  create index if not exists game_likes_game_idx on game_likes (game_id);

  create table if not exists user_achievements (
    user_id     text        not null references "user"(id) on delete cascade,
    achievement text        not null,
    unlocked_at timestamptz not null default now(),
    primary key (user_id, achievement)
  );

  create table if not exists notifications (
    id         uuid        primary key default gen_random_uuid(),
    user_id    text        not null references "user"(id) on delete cascade,
    kind       text        not null,
    data       jsonb       not null default '{}',
    read_at    timestamptz,
    created_at timestamptz not null default now()
  );
  create index if not exists notifications_user_idx on notifications (user_id, created_at desc);
  create index if not exists notifications_unread_idx on notifications (user_id) where read_at is null;

  create table if not exists follows (
    user_id    text        not null references "user"(id) on delete cascade,
    topic      text        not null check (topic ~ '^(all|game:[a-z0-9][a-z0-9-]{0,63})$'),
    email      boolean     not null default true,
    lang       text        not null default 'vi' check (lang in ('en', 'vi')),
    created_at timestamptz not null default now(),
    primary key (user_id, topic)
  );
  create index if not exists follows_topic_idx on follows (topic);

  create table if not exists devlog_announcements (
    slug       text        primary key,
    game       text,
    posts      jsonb       not null,
    recipients integer     not null default 0,
    emailed    integer     not null default 0,
    created_at timestamptz not null default now()
  );
`);
console.log('community: ok');

// Audit log: every admin write action (moderation, score deletes, ...).
await pool.query(`
  create table if not exists admin_actions (
    id         uuid        primary key default gen_random_uuid(),
    admin_id   text        references "user"(id) on delete set null,
    action     text        not null,          -- e.g. 'comment.hide', 'comment.delete', 'score.delete'
    target     text,                          -- id or slug of the affected object
    data       jsonb       not null default '{}',
    created_at timestamptz not null default now()
  );
  create index if not exists admin_actions_created_idx on admin_actions (created_at desc);
`);
console.log('admin_actions: ok');

// Per-recipient devlog email log, so a resend only reaches followers who were not emailed yet.
await pool.query(`
  create table if not exists devlog_emails (
    slug    text        not null references devlog_announcements(slug) on delete cascade,
    user_id text        not null references "user"(id) on delete cascade,
    sent_at timestamptz not null default now(),
    primary key (slug, user_id)
  );
`);
console.log('devlog_emails: ok');

// Banned players: their sessions are treated as signed out (see sessionOf in util.js).
await pool.query(`
  create table if not exists user_bans (
    user_id   text        primary key references "user"(id) on delete cascade,
    reason    text,
    banned_by text        references "user"(id) on delete set null,
    banned_at timestamptz not null default now()
  );
`);
console.log('user_bans: ok');

// Supporters (tips, Ko-fi, memberships) granted by an admin. Active while `until` is null or in the future.
// Revenue entries: money per month and source, entered by an admin until each source has an API.
await pool.query(`
  create table if not exists supporters (
    user_id    text        primary key references "user"(id) on delete cascade,
    note       text,
    since      timestamptz not null default now(),
    until      timestamptz,
    granted_by text        references "user"(id) on delete set null
  );

  create table if not exists revenue_entries (
    id         uuid          primary key default gen_random_uuid(),
    month      date          not null check (extract(day from month) = 1),
    source     text          not null check (source ~ '^[a-z0-9_]{1,32}$'),
    amount     numeric(14,2) not null check (amount >= 0),
    currency   text          not null check (currency ~ '^[A-Z]{3}$'),
    note       text,
    created_by text          references "user"(id) on delete set null,
    created_at timestamptz   not null default now()
  );
  create index if not exists revenue_entries_month_idx on revenue_entries (month desc);
`);
console.log('monetization: ok');

// Phase 3: monthly leaderboard seasons, Ko-fi payments, monthly digest emails.
await pool.query(`
  create table if not exists game_season_scores (
    season     text        not null check (season ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    user_id    text        not null references "user"(id) on delete cascade,
    game_id    text        not null,
    score      bigint      not null,
    updated_at timestamptz not null default now(),
    primary key (season, game_id, user_id)
  );
  create index if not exists game_season_rank on game_season_scores (season, game_id, score desc, updated_at asc);

  create table if not exists seasons_closed (
    season     text        primary key,
    champions  jsonb       not null default '[]',
    closed_at  timestamptz not null default now()
  );

  create table if not exists support_payments (
    id              text          primary key,              -- provider transaction id
    provider        text          not null,                 -- 'kofi'
    type            text          not null,                 -- Donation, Subscription, Commission, Shop Order
    email           text,
    from_name       text,
    amount          numeric(14,2) not null,
    currency        text          not null,
    is_subscription boolean       not null default false,
    tier_name       text,
    message         text,
    user_id         text          references "user"(id) on delete set null,
    created_at      timestamptz   not null default now()
  );
  create index if not exists support_payments_created_idx on support_payments (created_at desc);

  create table if not exists digests (
    month      text        primary key check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    sent       integer     not null default 0,
    created_at timestamptz not null default now()
  );
  create table if not exists digest_emails (
    month   text        not null references digests(month) on delete cascade,
    user_id text        not null references "user"(id) on delete cascade,
    sent_at timestamptz not null default now(),
    primary key (month, user_id)
  );
`);
console.log('phase3: ok');

// Blog: post views + reactions (B4.1, B4.2), email-only subscribers with double opt-in (B4.3).
await pool.query(`
  create table if not exists post_views (
    slug       text        not null,
    visitor    text        not null,
    day        date        not null default current_date,
    created_at timestamptz not null default now(),
    primary key (slug, visitor, day)
  );
  create index if not exists post_views_day_idx on post_views (day, slug);

  create table if not exists post_reactions (
    slug       text        not null,
    kind       text        not null check (kind in ('fire', 'game', 'idea', 'heart')),
    visitor    text        not null,
    user_id    text        references "user"(id) on delete set null,
    created_at timestamptz not null default now(),
    primary key (slug, kind, visitor)
  );
  create index if not exists post_reactions_visitor_idx on post_reactions (visitor);

  create table if not exists email_subscribers (
    id              uuid        primary key default gen_random_uuid(),
    email           text        not null unique check (email = lower(email) and char_length(email) <= 254),
    lang            text        not null default 'vi' check (lang in ('en', 'vi')),
    status          text        not null default 'pending' check (status in ('pending', 'active', 'unsubscribed')),
    confirm_sent_at timestamptz,
    confirmed_at    timestamptz,
    unsubscribed_at timestamptz,
    created_at      timestamptz not null default now()
  );
  create index if not exists email_subscribers_active_idx on email_subscribers (status) where status = 'active';

  create table if not exists subscriber_devlog_emails (
    slug          text        not null references devlog_announcements(slug) on delete cascade,
    subscriber_id uuid        not null references email_subscribers(id) on delete cascade,
    sent_at       timestamptz not null default now(),
    primary key (slug, subscriber_id)
  );
  create table if not exists subscriber_digest_emails (
    month         text        not null references digests(month) on delete cascade,
    subscriber_id uuid        not null references email_subscribers(id) on delete cascade,
    sent_at       timestamptz not null default now(),
    primary key (month, subscriber_id)
  );
`);
console.log('blog: ok');

// Traffic sources (referrer + UTM), one row per visit (landing). visitor = salted IP+UA hash, never the IP.
await pool.query(`
  create table if not exists site_visits (
    id         bigserial   primary key,
    created_at timestamptz not null default now(),
    day        date        not null default current_date,
    visitor    text        not null,
    source     text        not null,
    medium     text        not null,
    campaign   text,
    term       text,
    content    text,
    ref_host   text,
    ref_url    text,
    landing    text        not null,
    lang       text,
    country    text,
    device     text
  );
  create index if not exists site_visits_day_idx on site_visits (day, source);
  create index if not exists site_visits_visitor_idx on site_visits (visitor, created_at desc);
`);
console.log('site_visits: ok');

// Behaviour: one row per page view (time engaged, scroll depth, previous page, web vitals) and the events on it.
// sid = per-tab session id (new after 30 min idle), cid = random id kept in localStorage (new vs returning).
await pool.query(`
  create table if not exists page_views (
    id         bigserial   primary key,
    created_at timestamptz not null default now(),
    day        date        not null default current_date,
    pv         text        not null unique,
    sid        text        not null,
    cid        text        not null,
    visitor    text        not null,
    path       text        not null,
    prev_path  text,
    entry      boolean     not null default false,
    is_return  boolean     not null default false,
    source     text,
    medium     text,
    campaign   text,
    lang       text,
    country    text,
    device     text,
    engaged_ms integer     not null default 0,
    scroll     smallint    not null default 0,
    seen_at    timestamptz,
    lcp_ms     integer,
    inp_ms     integer,
    cls        real,
    fcp_ms     integer,
    ttfb_ms    integer
  );
  alter table page_views add column if not exists campaign text;
  alter table page_views add column if not exists seen_at timestamptz;
  alter table page_views add column if not exists lcp_ms integer;
  alter table page_views add column if not exists inp_ms integer;
  alter table page_views add column if not exists cls real;
  alter table page_views add column if not exists fcp_ms integer;
  alter table page_views add column if not exists ttfb_ms integer;
  create index if not exists page_views_day_idx on page_views (day);
  create index if not exists page_views_sid_idx on page_views (sid, created_at);
  create index if not exists page_views_cid_idx on page_views (cid, created_at);
  create index if not exists page_views_recent_idx on page_views (created_at desc);

  -- kind: outbound | cta | play | signup | subscribe | search (value = result count)
  create table if not exists page_events (
    id         bigserial   primary key,
    created_at timestamptz not null default now(),
    day        date        not null default current_date,
    pv         text        not null,
    sid        text        not null,
    path       text        not null,
    kind       text        not null,
    target     text        not null,
    value      real
  );
  create index if not exists page_events_day_idx on page_events (day, kind);
  -- notfound: detail = where the visitor came from; jserror: detail = file:line:col (or the game iframe)
  alter table page_events add column if not exists detail text;

  -- page_clicks (first release) was renamed page_events: move its rows over once, then drop it.
  do $$ begin
    if to_regclass('page_clicks') is not null then
      insert into page_events (created_at, day, pv, sid, path, kind, target)
        select created_at, day, pv, sid, path, kind, target from page_clicks;
      drop table page_clicks;
    end if;
  end $$;

  -- Notes shown on the traffic chart ("posted devlog #5", "shared in a Facebook group").
  create table if not exists traffic_notes (
    id         bigserial   primary key,
    day        date        not null,
    text       text        not null check (char_length(text) between 1 and 200),
    created_by text,
    created_at timestamptz not null default now()
  );
  create index if not exists traffic_notes_day_idx on traffic_notes (day);
`);
console.log('page_views: ok');

// Google Search Console, copied daily by scripts/gsc-sync.mjs (the Google key stays in GitHub secrets).
// gsc_days = site totals per day; gsc_rows = per day, query and page (Google leaves out rare / anonymised queries).
await pool.query(`
  create table if not exists gsc_days (
    day         date    primary key,
    clicks      integer not null,
    impressions integer not null,
    ctr         real    not null,
    position    real
  );
  create table if not exists gsc_rows (
    day         date    not null,
    query       text    not null,
    page        text    not null,
    clicks      integer not null,
    impressions integer not null,
    position    real    not null,
    primary key (day, query, page)
  );
  create index if not exists gsc_rows_day_idx on gsc_rows (day);
  create table if not exists gsc_sync (
    id         integer     primary key check (id = 1),
    synced_at  timestamptz not null,
    site       text,
    first_day  date,
    last_day   date,
    rows       integer,
    note       text
  );
`);
console.log('gsc: ok');

// Proactive marketing (phase A): behaviour events, per-user traits, outreach log + holdout, reminder opt-out.
await pool.query(`
  create table if not exists events (
    id         bigserial   primary key,
    name       text        not null check (name ~ '^[a-z_]+(\\.[a-z_]+)*$'),
    user_id    text        references "user"(id) on delete cascade,
    visitor    text,
    props      jsonb       not null default '{}',
    created_at timestamptz not null default now()
  );
  create index if not exists events_name_idx on events (name, created_at desc);
  create index if not exists events_user_idx on events (user_id, created_at desc) where user_id is not null;
  create index if not exists events_visitor_idx on events (visitor, created_at desc) where visitor is not null;

  create table if not exists user_traits (
    user_id       text        primary key references "user"(id) on delete cascade,
    last_seen     timestamptz,
    play_days     integer     not null default 0,
    play_days_30d integer     not null default 0,
    favorite_game text,
    lang          text        not null default 'vi' check (lang in ('en', 'vi')),
    email_ok      boolean     not null default false,
    lifecycle     text        not null default 'member',
    updated_at    timestamptz not null default now()
  );
  create index if not exists user_traits_last_seen_idx on user_traits (last_seen);

  create table if not exists outreach_log (
    id          bigserial   primary key,
    user_id     text        not null references "user"(id) on delete cascade,
    campaign    text        not null,
    dedupe_key  text        not null,
    channel     text        not null check (channel in ('inapp', 'email', 'none')),
    status      text        not null check (status in ('sent', 'holdout', 'failed')),
    data        jsonb       not null default '{}',
    created_at  timestamptz not null default now(),
    unique (user_id, campaign, dedupe_key)
  );
  create index if not exists outreach_log_user_idx on outreach_log (user_id, created_at desc);
  create index if not exists outreach_log_campaign_idx on outreach_log (campaign, created_at desc);

  create table if not exists marketing_prefs (
    user_id         text        primary key references "user"(id) on delete cascade,
    reminder_emails boolean     not null default true,
    updated_at      timestamptz not null default now()
  );
`);
console.log('marketing: ok');

// Proactive marketing (phase B): Web Push subscriptions, and the push channel in outreach_log.
await pool.query(`
  create table if not exists push_subscriptions (
    id          uuid        primary key default gen_random_uuid(),
    user_id     text        not null references "user"(id) on delete cascade,
    endpoint    text        not null unique check (char_length(endpoint) <= 1000),
    p256dh      text        not null check (char_length(p256dh) <= 200),
    auth        text        not null check (char_length(auth) <= 100),
    lang        text        not null default 'vi' check (lang in ('en', 'vi')),
    failures    integer     not null default 0,
    created_at  timestamptz not null default now(),
    last_ok_at  timestamptz
  );
  create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id);

  alter table outreach_log drop constraint if exists outreach_log_channel_check;
  alter table outreach_log add constraint outreach_log_channel_check check (channel in ('inapp', 'email', 'push', 'none'));
  -- Every channel one message used; channel stays the main one (email > push > inapp) for the email cap.
  alter table outreach_log add column if not exists channels text[] not null default '{}';
`);
console.log('push: ok');

// X auto-post was removed (the X API charges $0.20 per post with a link): drop its tables if they were created.
await pool.query('drop table if exists x_posts; drop table if exists x_account;');

await pool.end();
