// Growth Engine M3.2: channels we post to by hand. Not used by the site; read by scripts/channels.mjs,
// scripts/distribution-pack.mjs (which subreddits get a draft) and the daily brief (whose turn it is).
//
// After posting, set `lastPosted` (YYYY-MM-DD) on that subreddit and push, so the brief waits `minDays` again.

export type RedditVoice =
  | "lesson" // what we learned / how it works; no "play my game" (r/gamedev, engine subs)
  | "show" // devlog: what's new, with the play link
  | "play"; // the game itself: direct play link, short (r/WebGames)

export interface Subreddit {
  /** Name without r/. */
  name: string;
  voice: RedditVoice;
  /** Gets a draft only for these kinds of post (default both). Tutorials have slugs starting with `tutorial-`. */
  kinds?: ("devlog" | "tutorial")[];
  /** Gets a draft only when the post has one of these tags (default any post). */
  tags?: string[];
  /** Only when the post's game is playable on the site. */
  playable?: boolean;
  /** Days to wait after posting there. */
  minDays: number;
  /** Weekdays self-promotion is allowed, 0 = Sunday (default any day). */
  days?: number[];
  /** Our summary of the self-promotion rules. Check `rulesUrl` before each post: rules change. */
  rules: string;
  rulesUrl: string;
  /** Last time we posted there, YYYY-MM-DD. */
  lastPosted?: string;
}

export const reddit: { account: string | null; subreddits: Subreddit[] } = {
  // Reddit username once the account exists (without u/). Until then the brief does not remind about Reddit.
  account: null,
  subreddits: [
    {
      name: "gamedev",
      voice: "lesson",
      minDays: 14,
      rules:
        "Not checked yet. A large developer forum: share the lesson or technique, not an ad. Read the sidebar and any self-promotion threads first.",
      rulesUrl: "https://www.reddit.com/r/gamedev/about/rules",
    },
    {
      name: "IndieDev",
      voice: "show",
      kinds: ["devlog"],
      minDays: 7,
      rules: "Not checked yet. Devlogs and progress posts are the usual content; read the rules first.",
      rulesUrl: "https://www.reddit.com/r/IndieDev/about/rules",
    },
    {
      name: "WebGames",
      voice: "play",
      kinds: ["devlog"],
      playable: true,
      minDays: 30,
      rules: "Not checked yet. Players, not developers: the game must be free and playable in the browser. Read the rules first.",
      rulesUrl: "https://www.reddit.com/r/WebGames/about/rules",
    },
    {
      // seo-task.md P4 (S4.3): players looking for games to try. Neon Survivor posts carry the "co-op" tag.
      name: "playmygame",
      voice: "play",
      tags: ["co-op", "bullet-heaven"],
      playable: true,
      minDays: 30,
      rules: "Not checked yet. A sub for sharing your own game with players: check the required post format (flair, title tags) first.",
      rulesUrl: "https://www.reddit.com/r/playmygame/about/rules",
    },
    {
      name: "godot",
      voice: "lesson",
      tags: ["godot"],
      minDays: 14,
      rules: "Not checked yet. Godot engine community: technical posts and tutorials. Read the rules first.",
      rulesUrl: "https://www.reddit.com/r/godot/about/rules",
    },
    {
      name: "threejs",
      voice: "lesson",
      tags: ["threejs", "three-js"],
      minDays: 14,
      rules: "Not checked yet. three.js community: show how it is built. Read the rules first.",
      rulesUrl: "https://www.reddit.com/r/threejs/about/rules",
    },
    {
      name: "roningaming",
      voice: "show",
      tags: ["ronin"],
      minDays: 14,
      rules: "Not checked yet. Ronin chain games. Read the rules first.",
      rulesUrl: "https://www.reddit.com/r/roningaming/about/rules",
    },
  ],
};
