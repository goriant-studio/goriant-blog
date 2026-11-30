// Danh sách game cho trang /en/games và /vi/games.
// Thêm game mới: thêm 1 mục vào mảng `games` với `addedAt` (YYYY-MM-DD).
// Trang Games tự sắp xếp theo `addedAt` giảm dần → game mới nhất luôn nằm trên cùng.

export type Lang = "en" | "vi";
type Localized = Record<Lang, string>;

export type GameCover =
  | { type: "image"; src: string; alt: Localized }
  | {
      type: "emoji";
      emoji: string;
      /** Dòng chữ nhỏ dưới emoji (tuỳ chọn) */
      label?: Localized;
      labelClass?: string;
      /** Class nền / viền cho khung cover */
      class: string;
    };

export interface GameButton {
  label: Localized;
  /** Link; `{lang}` được thay bằng ngôn ngữ. Không có href → hiện dạng nhãn (vd "Coming Soon") */
  href?: string;
  class: string;
}

export interface Game {
  id: string;
  /** Ngày thêm game, dùng để sắp xếp (mới nhất lên đầu) */
  addedAt: string;
  /** Chỉ hiện ở các ngôn ngữ này (mặc định: tất cả) */
  langs?: Lang[];
  title: Localized;
  cover: GameCover;
  badges?: { text: string; class: string }[];
  description: Localized;
  details: Record<Lang, string[]>;
  buttons: GameButton[];
}

const VIEW = { en: "View game", vi: "Xem game" };
const PLAY = { en: "Play on web →", vi: "Chơi web →" };
const PRIMARY = "rounded-full px-4 py-2 text-sm text-white";
const GRADIENT =
  "inline-flex items-center justify-center rounded-full bg-gradient-to-r px-6 py-3 text-sm font-medium text-white transition";

export const games: Game[] = [
  {
    id: "quantum",
    addedAt: "2026-11-30",
    title: { en: "Quantum Realm Adventure", vi: "Cuộc Phiêu Lưu Trong Lượng Tử Giới" },
    cover: {
      type: "image",
      src: "/images/quantum-adventure.jpg",
      alt: { en: "Quantum Realm Adventure gameplay", vi: "Cuộc Phiêu Lưu Trong Lượng Tử Giới gameplay" },
    },
    description: {
      en: "A top-down action adventure: Billy the scientist gets pulled into the quantum realm by his own Quantum Armor. Shrink and grow to slip through quantum gaps and find 5 core crystals to get home.",
      vi: "Game phiêu lưu hành động góc nhìn từ trên xuống: nhà khoa học Billy bị chính Giáp Lượng Tử của mình kéo vào lượng tử giới. Thu nhỏ, phóng to để lọt qua khe lượng tử và tìm 5 Tinh thể lõi để trở về nhà.",
    },
    details: {
      en: ["Status: Playable demo", "Engine: HTML5 Canvas (JavaScript)", "Platforms: Web"],
      vi: ["Trạng thái: Bản chơi thử", "Engine: HTML5 Canvas (JavaScript)", "Nền tảng: Web"],
    },
    buttons: [
      {
        label: PLAY,
        href: "https://quantum.goriant.com",
        class: `${GRADIENT} from-sky-500 to-indigo-600 hover:from-indigo-600 hover:to-sky-500`,
      },
    ],
  },
  {
    id: "hearth",
    addedAt: "2026-11-26T08:13",
    title: { en: "Hearth", vi: "Hearth" },
    cover: { type: "image", src: "/images/hearth.svg", alt: { en: "Hearth artwork", vi: "Tranh Hearth" } },
    description: {
      en: "A kingdom-building strategy game. Build houses around the hearth, grow farms, train soldiers and lead your army into battle against raider hordes.",
      vi: "Game chiến thuật xây dựng vương quốc. Dựng nhà quanh ngọn lửa, làm nông trại, huấn luyện lính và dẫn quân chiến đấu với lũ cướp.",
    },
    details: {
      en: ["Status: Web Prototype", "Platforms: Web"],
      vi: ["Trạng thái: Bản Web Prototype", "Nền tảng: Web"],
    },
    buttons: [
      { label: VIEW, href: "/{lang}/games/hearth", class: `${PRIMARY} bg-amber-600` },
      {
        label: { en: "Play on web →", vi: "Chơi trên web →" },
        href: "/{lang}/games/hearth/play",
        class: `${GRADIENT} from-amber-500 to-orange-600 hover:from-orange-600 hover:to-amber-500`,
      },
    ],
  },
  {
    id: "echoes-of-memory",
    addedAt: "2026-11-26T07:59",
    title: { en: "Echoes of Memory", vi: "Echoes of Memory" },
    cover: {
      type: "image",
      src: "/images/echoes-of-memory.svg",
      alt: { en: "Echoes of Memory artwork", vi: "Tranh Echoes of Memory" },
    },
    description: {
      en: "A story-driven RPG about rediscovering what was lost. Wander a dreamlike world, talk to the people you once knew and collect memory fragments to uncover your past.",
      vi: "Game nhập vai kể chuyện về hành trình tìm lại những điều đã mất. Lang thang trong thế giới như mơ, trò chuyện với những người bạn từng quen và thu thập mảnh ký ức.",
    },
    details: {
      en: ["Status: Web Prototype", "Platforms: Web"],
      vi: ["Trạng thái: Bản Web Prototype", "Nền tảng: Web"],
    },
    buttons: [
      { label: VIEW, href: "/{lang}/games/echoes-of-memory", class: `${PRIMARY} bg-violet-600` },
      {
        label: { en: "Play on web →", vi: "Chơi trên web →" },
        href: "/{lang}/games/echoes-of-memory/play",
        class: `${GRADIENT} from-violet-500 to-indigo-600 hover:from-indigo-600 hover:to-violet-500`,
      },
    ],
  },
  {
    id: "alchecode-td",
    addedAt: "2026-11-07T15:30",
    title: { en: "AlcheCode TD (The Alchemist)", vi: "Nhà Giả Kim (AlcheCode TD)" },
    cover: {
      type: "emoji",
      emoji: "⚗️",
      label: { en: "ALCHECODE TD — THE ALCHEMIST", vi: "NHÀ GIẢ KIM — ALCHECODE TD" },
      labelClass: "text-purple-300",
      class:
        "bg-gradient-to-br from-purple-950/80 via-slate-900 to-fuchsia-950/80 border-purple-500/30 shadow-[0_0_25px_rgba(192,132,252,0.12)]",
    },
    description: {
      en: "An Alchemy Tower Defense game with a Global Codex. Fuse 2–3 elements in the Cauldron to craft mutated towers and command your Alchemist hero!",
      vi: "Game Thủ Thành kết hợp Lò Giả Kim & Sách Đồ Giám Toàn Cầu. Hợp nhất 2–3 nguyên tố để đúc Tháp Đột Biến và điều khiển Tướng chiến đấu!",
    },
    details: {
      en: ["Status: Playable Prototype (Global Codex & Ranking)", "Engine: Phaser 3 + Cloudflare Workers", "Platforms: Web"],
      vi: ["Trạng thái: Playable Prototype (Global Codex & Ranking)", "Engine: Phaser 3 + Cloudflare Workers", "Nền tảng: Web"],
    },
    buttons: [
      { label: VIEW, href: "/{lang}/games/alchecode-td", class: `${PRIMARY} bg-purple-600` },
      {
        label: PLAY,
        href: "/{lang}/games/alchecode-td/play",
        class: `${GRADIENT} from-purple-500 to-fuchsia-600 hover:from-fuchsia-600 hover:to-purple-500`,
      },
    ],
  },
  {
    id: "neon-survivor",
    addedAt: "2026-11-07T14:20",
    title: { en: "Neon Survivor", vi: "Neon Survivor" },
    cover: {
      type: "emoji",
      emoji: "⚡",
      label: { en: "NEON PROTOCOL: SWARM", vi: "NEON PROTOCOL: SWARM" },
      labelClass: "text-cyan-300",
      class:
        "bg-gradient-to-br from-cyan-950/80 via-slate-900 to-fuchsia-950/80 border-cyan-500/30 shadow-[0_0_25px_rgba(0,243,255,0.12)]",
    },
    description: {
      en: "A co-op cyber action survival game. Battle endless swarms solo or link up with teammates using the Laser Tether!",
      vi: "Game hành động sinh tồn phong cách Cyber hỗ trợ Solo & Co-op. Kết nối tia Laser Tether cùng đồng đội để càn quét bầy quái vật!",
    },
    details: {
      en: ["Status: Playable Prototype (Solo & Co-op)", "Engine: Phaser 3 + Cloudflare Workers", "Platforms: Web"],
      vi: ["Trạng thái: Playable Prototype (Solo & Co-op)", "Engine: Phaser 3 + Cloudflare Workers", "Nền tảng: Web"],
    },
    buttons: [
      { label: VIEW, href: "/{lang}/games/neon-survivor", class: `${PRIMARY} bg-cyan-600` },
      {
        label: PLAY,
        href: "/{lang}/games/neon-survivor/play",
        class: `${GRADIENT} from-cyan-500 to-blue-600 hover:from-blue-600 hover:to-cyan-500`,
      },
    ],
  },
  {
    id: "juice-fruit",
    addedAt: "2026-11-06",
    title: { en: "Juice Fruit", vi: "Juice Fruit" },
    cover: {
      type: "image",
      src: "/images/juice-fruit-game.jpg",
      alt: { en: "Juice Fruit gameplay", vi: "Juice Fruit gameplay" },
    },
    description: {
      en: "A memory game where you flip matching card pairs.",
      vi: "Game lật 2 card trùng nhau luyện trí nhớ",
    },
    details: {
      en: ["Status: Playable Prototype", "Engine: Phaser 3", "Platforms: Web, Android"],
      vi: ["Trạng thái: Playable Prototype", "Engine: Phaser 3", "Nền tảng: Web, Android"],
    },
    buttons: [
      { label: VIEW, href: "/{lang}/games/juice-fruit", class: `${PRIMARY} bg-pink-600` },
      {
        label: PLAY,
        href: "/{lang}/games/juice-fruit/play",
        class: `${GRADIENT} from-pink-500 to-rose-500 hover:from-rose-500 hover:to-pink-500`,
      },
    ],
  },
  {
    id: "your-city",
    addedAt: "2026-07-08",
    title: { en: "Your City", vi: "Your City" },
    cover: {
      type: "emoji",
      emoji: "🏙️",
      class: "bg-gradient-to-br from-amber-900/40 to-orange-900/40 border-white/10",
    },
    description: {
      en: "A SimCity-inspired city-building game. Place roads, zones, and buildings to grow your own city!",
      vi: "Game xây dựng thành phố lấy cảm hứng từ SimCity. Đặt đường, phân khu và xây công trình để phát triển thành phố!",
    },
    details: {
      en: ["Status: Early Development", "Engine: Phaser 3", "Platforms: Web"],
      vi: ["Trạng thái: Đang Phát Triển", "Engine: Phaser 3", "Nền tảng: Web"],
    },
    buttons: [
      { label: VIEW, href: "/{lang}/games/your-city", class: `${PRIMARY} bg-amber-600` },
      {
        label: { en: "🚧 Coming Soon", vi: "🚧 Sắp Ra Mắt" },
        class: `${GRADIENT} from-amber-500 to-orange-500`,
      },
    ],
  },
  {
    id: "snake-3d",
    addedAt: "2026-03-15",
    title: { en: "Snake3D", vi: "Snake3D" },
    cover: {
      type: "emoji",
      emoji: "🐍",
      class: "bg-gradient-to-br from-green-900/40 to-teal-900/40 border-white/10",
    },
    description: {
      en: "A modern 3D take on the classic snake game, built with Three.js. Navigate 3D space, eat food, and grow!",
      vi: "Phiên bản 3D hiện đại của game rắn cổ điển, xây dựng bằng Three.js. Di chuyển trong 3D, ăn mồi và lớn lên!",
    },
    details: {
      en: ["Status: Web Prototype", "Engine: Three.js", "Platforms: Web"],
      vi: ["Trạng thái: Web Prototype", "Engine: Three.js", "Nền tảng: Web"],
    },
    buttons: [
      { label: VIEW, href: "/{lang}/games/snake-3d", class: `${PRIMARY} bg-green-600` },
      {
        label: PLAY,
        href: "/{lang}/games/snake-3d/play",
        class: `${GRADIENT} from-green-500 to-teal-500 hover:from-teal-500 hover:to-green-500`,
      },
    ],
  },
  {
    id: "sprint-hero",
    addedAt: "2026-01-02",
    langs: ["vi"],
    title: { en: "Sprint Hero", vi: "Sprint Hero" },
    cover: {
      type: "image",
      src: "/images/sprint-hero-01.webp",
      alt: { en: "Sprint Hero gameplay", vi: "Sprint Hero gameplay" },
    },
    badges: [
      { text: "Community", class: "bg-white/10 text-white/70" },
      { text: "Archived", class: "bg-yellow-500/20 text-yellow-300" },
    ],
    description: {
      en: "",
      vi: "Một game tốc độ cao sinh ra từ quan sát đời thực. Không chạy theo đồ họa, tập trung vào phản xạ và quyết định trong tích tắc.",
    },
    details: {
      en: [],
      vi: ["Tác giả: Phạm Mỹ Mãn", "Trạng thái: Ngừng duy trì trên Android & iOS", "Vai trò: Community game / Case study"],
    },
    buttons: [
      {
        label: { en: "Read the story →", vi: "Xem câu chuyện →" },
        href: "/{lang}/games/sprint-hero",
        class: "rounded-full border border-white/20 px-4 py-2 text-sm text-white/80 hover:border-white/40 transition",
      },
      {
        label: { en: "▶ Watch Gameplay", vi: "▶ Watch Gameplay" },
        href: "https://www.youtube.com/watch?v=DQizFJ7mBK4",
        class:
          "inline-flex items-center justify-center rounded-full bg-gradient-to-r from-red-500 to-red-600 px-5 py-2 text-sm font-medium text-white hover:from-red-600 hover:to-red-700 transition",
      },
    ],
  },
  {
    id: "maze-escape",
    addedAt: "2025-12-13",
    title: { en: "MazeEscape", vi: "MazeEscape" },
    cover: {
      type: "image",
      src: "/images/maze-escape.png",
      alt: { en: "MazeEscape gameplay", vi: "MazeEscape gameplay" },
    },
    description: {
      en: "A top-down maze game focused on movement, dodging enemies, and level design.",
      vi: "Game mê cung góc nhìn từ trên xuống, tập trung vào di chuyển, né tránh kẻ địch và thiết kế bản đồ.",
    },
    details: {
      en: ["Status: Early Prototype", "Engine: Godot", "Platforms: Web, Android"],
      vi: ["Trạng thái: Early Prototype", "Engine: Godot", "Nền tảng: Web, Android"],
    },
    buttons: [
      { label: VIEW, href: "/{lang}/games/maze-escape", class: `${PRIMARY} bg-purple-600` },
      {
        label: PLAY,
        href: "/{lang}/games/maze-escape/play",
        class: `${GRADIENT} from-purple-500 to-blue-500 hover:from-blue-500 hover:to-purple-500`,
      },
    ],
  },
];

/** Game của 1 ngôn ngữ, mới nhất lên đầu */
export function getGames(lang: Lang): Game[] {
  return games
    .filter((g) => !g.langs || g.langs.includes(lang))
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}
