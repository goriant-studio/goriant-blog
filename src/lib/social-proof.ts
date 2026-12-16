// Public counters (plays, likes, views, ranked players) only show once they are past these numbers.
// A visible "▶ 1 · ❤ 0" or "1 player ranked" tells a new visitor the site is empty; below the bar the
// counter is left out (the feature itself, e.g. the Like button, keeps working).
export const MIN_PUBLIC = {
  plays: 100,
  likes: 10,
  views: 50,
  rankedPlayers: 10,
} as const;
