// Growth Engine M2.3: the queue of post ideas. Not used by the site; read by scripts/ideas.mjs, the daily brief,
// `new-devlog.mjs --idea <id>` and lint-content.mjs.
//
// Order = priority: the first open ideas are the ones the brief suggests next.
// Status comes from the blog, not from this file: once src/content/blog-{en,vi}/<id>.md exists the idea is a
// draft, then scheduled (future date), then published. Set `dropped: true` to keep an idea out of the queue.

export type IdeaSource =
  | "search" // a Search Console query with impressions and no matching post (M2.4)
  | "devlog" // a game or series that is due a post
  | "roadmap" // something about to ship
  | "reader"; // asked for in a comment, Discord, email

export interface ContentIdea {
  /** The post's slug once written (lowercase, a-z 0-9 and dashes). */
  id: string;
  /** Working title, either language. */
  title: string;
  source: IdeaSource;
  /** Where it came from: the query, the roadmap item, the comment. */
  note: string;
  /** Devlog key of the game (`devlog.key` in games.ts), if any. */
  game?: string;
  /** Languages to write it in (default both). */
  langs?: ("en" | "vi")[];
  /** Day the idea was added, YYYY-MM-DD. */
  added: string;
  dropped?: boolean;
}

export const ideas: ContentIdea[] = [
  {
    id: "neon-survivor-devlog-03-ronin-mainnet",
    title: "Neon Survivor Devlog #3: from Saigon testnet to Ronin mainnet",
    source: "roadmap",
    note: "Devlog #2 ends with the road to mainnet; write it when badges and the shop go live there.",
    game: "Neon Survivor",
    added: "2026-12-14",
  },
  {
    id: "alchecode-td-devlog-02",
    title: "AlcheCode TD Devlog #2",
    source: "devlog",
    note: "Game is marked hot but has only one devlog (2026-11-07).",
    game: "AlcheCode TD",
    added: "2026-12-14",
  },
  {
    id: "tutorial-ronin-soulbound-badges-browser-game",
    title: "Tutorial: soulbound achievement badges for a browser game on Ronin",
    source: "devlog",
    note: "The how-it-works part of Neon Survivor Devlog #2 as a step-by-step tutorial.",
    game: "Neon Survivor",
    added: "2026-12-14",
  },
  {
    id: "tutorial-phaser-cloudflare-workers-multiplayer",
    title: "Tutorial: a co-op Phaser 3 game on Cloudflare Workers",
    source: "devlog",
    note: "Neon Survivor and AlcheCode TD share this stack; no tutorial on it yet.",
    added: "2026-12-14",
  },
  {
    id: "quantum-realm-adventure-devlog-01",
    title: "Quantum Realm Adventure Devlog #1",
    source: "devlog",
    note: "New game on the site with no post yet.",
    added: "2026-12-14",
  },
  {
    id: "hearth-devlog-01",
    title: "Hearth Devlog #1",
    source: "devlog",
    note: "New game on the site with no post yet.",
    added: "2026-12-14",
  },
  {
    id: "echoes-of-memory-devlog-01",
    title: "Echoes of Memory Devlog #1",
    source: "devlog",
    note: "New game on the site with no post yet.",
    added: "2026-12-14",
  },
  {
    id: "your-city-devlog-01",
    title: "Your City Devlog #1",
    source: "roadmap",
    note: "Work in progress, not playable yet; a first look builds interest before launch.",
    added: "2026-12-14",
  },
  {
    id: "snake3d-devlog-03",
    title: "Snake 3D Devlog #3",
    source: "devlog",
    note: "Last devlog 2026-03-15.",
    game: "Snake3D",
    added: "2026-12-14",
  },
  {
    id: "juice-fruit-devlog-02",
    title: "Juice Fruit Devlog #2",
    source: "devlog",
    note: "Only devlog is Day 1 (2025-12-10).",
    game: "Juice Fruit",
    added: "2026-12-14",
  },
];
