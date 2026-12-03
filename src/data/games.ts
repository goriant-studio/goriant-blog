export type Lang = "en" | "vi";
export type Category = "action" | "puzzle" | "strategy" | "rpg";
export type Badge = "new" | "hot" | "wip" | "archived";

export interface Game {
  slug: string;
  name: { en: string; vi: string };
  desc: { en: string; vi: string };
  categories: Category[];
  badge?: Badge;
  featured?: boolean;
  /** Real artwork. If missing, the card renders `emoji` on `gradient`. */
  image?: string;
  emoji?: string;
  /** Tailwind gradient classes used as the art fallback. */
  gradient?: string;
  engine?: string;
  /** Has a /play page (or an external `playUrl`). */
  playable: boolean;
  /** External play link; replaces the /play page when set. */
  playUrl?: string;
  /** Has its own /{lang}/games/{slug} page (default: true). */
  hasPage?: boolean;
  /** Only listed for these languages (default: both). */
  langs?: Lang[];
  /** Release / last major update, used for sorting "new". */
  date: string;
}

export const games: Game[] = [
  {
    slug: "quantum",
    name: { en: "Quantum Realm Adventure", vi: "Cuộc Phiêu Lưu Trong Lượng Tử Giới" },
    desc: {
      en: "A top-down action adventure: Billy the scientist gets pulled into the quantum realm by his own Quantum Armor. Shrink and grow to slip through quantum gaps and find 5 core crystals to get home.",
      vi: "Game phiêu lưu hành động góc nhìn từ trên xuống: nhà khoa học Billy bị chính Giáp Lượng Tử của mình kéo vào lượng tử giới. Thu nhỏ, phóng to để lọt qua khe lượng tử và tìm 5 Tinh thể lõi để trở về nhà.",
    },
    categories: ["action"],
    badge: "new",
    image: "/images/quantum-adventure.jpg",
    engine: "HTML5 Canvas (JavaScript)",
    playable: true,
    playUrl: "https://quantum.goriant.com",
    hasPage: false,
    date: "2026-11-30",
  },
  {
    slug: "hearth",
    name: { en: "Hearth", vi: "Hearth" },
    desc: {
      en: "A kingdom-building strategy game. Build houses around the hearth, grow farms, train soldiers and lead your army against raider hordes.",
      vi: "Game chiến thuật xây dựng vương quốc. Dựng nhà quanh ngọn lửa, làm nông trại, huấn luyện lính và dẫn quân chiến đấu với lũ cướp.",
    },
    categories: ["strategy"],
    badge: "new",
    featured: true,
    image: "/images/hearth.svg",
    playable: true,
    date: "2026-11-26T08:13",
  },
  {
    slug: "echoes-of-memory",
    name: { en: "Echoes of Memory", vi: "Echoes of Memory" },
    desc: {
      en: "A story-driven RPG about rediscovering what was lost. Wander a dreamlike world and collect memory fragments to uncover your past.",
      vi: "Game nhập vai kể chuyện về hành trình tìm lại những điều đã mất. Lang thang trong thế giới như mơ và thu thập mảnh ký ức.",
    },
    categories: ["rpg"],
    badge: "new",
    featured: true,
    image: "/images/echoes-of-memory.svg",
    playable: true,
    date: "2026-11-26T07:59",
  },
  {
    slug: "neon-survivor",
    name: { en: "Neon Survivor", vi: "Neon Survivor" },
    desc: {
      en: "A co-op cyber action survival game. Battle endless swarms solo or link up with teammates using the Laser Tether!",
      vi: "Game hành động sinh tồn phong cách Cyber hỗ trợ Solo & Co-op. Kết nối tia Laser Tether cùng đồng đội để càn quét bầy quái vật!",
    },
    categories: ["action"],
    badge: "hot",
    featured: true,
    image: "/images/neon-survivor.svg?v=2",
    engine: "Phaser 3 + Cloudflare Workers",
    playable: true,
    date: "2026-11-07T14:20",
  },
  {
    slug: "alchecode-td",
    name: { en: "AlcheCode TD", vi: "Nhà Giả Kim (AlcheCode TD)" },
    desc: {
      en: "Alchemy tower defense with a Global Codex. Fuse 2–3 elements in the Cauldron to craft mutated towers and command your Alchemist hero!",
      vi: "Game Thủ Thành kết hợp Lò Giả Kim & Sách Đồ Giám Toàn Cầu. Hợp nhất 2–3 nguyên tố để đúc Tháp Đột Biến và điều khiển Tướng chiến đấu!",
    },
    categories: ["strategy"],
    badge: "hot",
    emoji: "⚗️",
    gradient: "from-purple-950 via-slate-900 to-fuchsia-950",
    engine: "Phaser 3 + Cloudflare Workers",
    playable: true,
    date: "2026-11-07T15:30",
  },
  {
    slug: "snake-3d",
    name: { en: "Snake 3D", vi: "Snake 3D" },
    desc: {
      en: "A modern 3D take on the classic snake game, built with Three.js. Navigate 3D space, eat food, and grow!",
      vi: "Phiên bản 3D hiện đại của game rắn cổ điển, xây dựng bằng Three.js. Di chuyển trong 3D, ăn mồi và lớn lên!",
    },
    categories: ["action"],
    emoji: "🐍",
    gradient: "from-green-900 to-teal-900",
    engine: "Three.js",
    playable: true,
    date: "2026-03-15",
  },
  {
    slug: "juice-fruit",
    name: { en: "Juice Fruit", vi: "Juice Fruit" },
    desc: {
      en: "A memory game where you flip matching card pairs.",
      vi: "Game lật 2 card trùng nhau luyện trí nhớ.",
    },
    categories: ["puzzle"],
    image: "/images/juice-fruit-game.jpg",
    engine: "Phaser 3",
    playable: true,
    date: "2026-11-06",
  },
  {
    slug: "maze-escape",
    name: { en: "Maze Escape", vi: "Maze Escape" },
    desc: {
      en: "A top-down maze game focused on movement, dodging enemies, and level design.",
      vi: "Game mê cung góc nhìn từ trên xuống, tập trung vào di chuyển, né tránh kẻ địch và thiết kế bản đồ.",
    },
    categories: ["action", "puzzle"],
    image: "/images/maze-escape.png",
    engine: "Godot",
    playable: true,
    date: "2025-12-13",
  },
  {
    slug: "your-city",
    name: { en: "Your City", vi: "Your City" },
    desc: {
      en: "A SimCity-inspired city-building game. Place roads, zones, and buildings to grow your own city!",
      vi: "Game xây dựng thành phố lấy cảm hứng từ SimCity. Đặt đường, phân khu và xây công trình để phát triển thành phố!",
    },
    categories: ["strategy"],
    badge: "wip",
    emoji: "🏙️",
    gradient: "from-amber-900 to-orange-900",
    engine: "Phaser 3",
    playable: false,
    date: "2026-07-08",
  },
  {
    slug: "sprint-hero",
    name: { en: "Sprint Hero", vi: "Sprint Hero" },
    desc: {
      en: "A fast-paced reflex game born from real-life observation.",
      vi: "Một game tốc độ cao sinh ra từ quan sát đời thực. Tập trung vào phản xạ và quyết định trong tích tắc.",
    },
    categories: ["action"],
    badge: "archived",
    image: "/images/sprint-hero-01.webp",
    playable: false,
    langs: ["vi"],
    date: "2026-01-02",
  },
];

export const categories: { id: Category; icon: string; en: string; vi: string }[] = [
  { id: "action", icon: "⚔️", en: "Action", vi: "Hành động" },
  { id: "puzzle", icon: "🧩", en: "Puzzle", vi: "Giải đố" },
  { id: "strategy", icon: "🏰", en: "Strategy", vi: "Chiến thuật" },
  { id: "rpg", icon: "📖", en: "RPG", vi: "Nhập vai" },
];

export function gamesFor(lang: Lang): Game[] {
  return games
    .filter((g) => !g.langs || g.langs.includes(lang))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function detailUrl(g: Game, lang: Lang): string | undefined {
  if (g.hasPage === false) return g.playUrl;
  return `/${lang}/games/${g.slug}`;
}

export function isExternal(url: string) {
  return /^https?:\/\//.test(url);
}

/** Primary click target: play page if playable, else the detail page. */
export function primaryUrl(g: Game, lang: Lang) {
  if (g.playUrl) return g.playUrl;
  return g.playable ? `/${lang}/games/${g.slug}/play` : (detailUrl(g, lang) ?? "#");
}
