// B5.3 Roadmap per game (site slug from games.ts): what is being built now, next, and later.
// Shown on the game's page and on /<lang>/now/. A game without an entry shows only its latest devlog there.
// Keep each item one short line, in both languages; bump `updated` whenever you edit a game's lists.
import type { L } from "./games";

export interface Roadmap {
  /** YYYY-MM-DD */
  updated: string;
  now: L[];
  next?: L[];
  later?: L[];
}

export const roadmaps: Record<string, Roadmap> = {
  // "neon-survivor": {
  //   updated: "2026-12-10",
  //   now: [{ en: "Boss wave balance", vi: "Cân bằng màn boss" }],
  //   next: [{ en: "Co-op lobby", vi: "Phòng chờ co-op" }],
  //   later: [{ en: "Steam release", vi: "Phát hành Steam" }],
  // },
};
