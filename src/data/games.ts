import { neonSurvivorGuide } from "./guides/neon-survivor.ts";
import { snake3dGuide } from "./guides/snake-3d.ts";
import { mazeEscapeGuide } from "./guides/maze-escape.ts";
import { alchecodeGuide } from "./guides/alchecode-td.ts";
import { juiceFruitGuide } from "./guides/juice-fruit.ts";
import { hearthGuide } from "./guides/hearth.ts";
import { echoesGuide } from "./guides/echoes-of-memory.ts";
import { kienOiGuide } from "./guides/kien-oi.ts";

export type Lang = "en" | "vi";
export type Category = "action" | "puzzle" | "strategy" | "rpg";
export type Badge = "new" | "hot" | "wip" | "archived";
/** Other places the game is published (T1.5 itch.io, T2.1 portals, T2.4 Steam). */
export type Store = "steam" | "itch" | "crazygames" | "poki" | "gamedistribution" | "newgrounds";

export type Accent = "cyan" | "purple" | "violet" | "amber" | "orange" | "pink" | "green";

/** A string in both languages. */
export type L = { en: string; vi: string };

export type Preview =
  /** `webp`: smaller animated copy of `src`, served first through <picture>. width/height: intrinsic size (no layout shift).
   *  `video`: muted looping clip shown instead of the picture (PreviewMedia.astro); `src` stays for og/itch and old links. */
  | {
      kind: "image";
      src: string;
      alt: L;
      label?: L;
      webp?: string;
      video?: { webm: string; mp4: string; poster: string };
      width?: number;
      height?: number;
    }
  | { kind: "art"; emoji: string; title?: L; subtitle?: L; label?: L }
  | { kind: "iframe"; src: string; label?: L };

/** One H2 section of a game's guide (seo-task.md P2). Plain text: rendered escaped. */
export interface GuideSection {
  /** Anchor id, the same in both languages. */
  id: string;
  h2: string;
  body?: string[];
  list?: string[];
  table?: { head: string[]; rows: string[][] };
  /** Also emitted as schema.org FAQPage. */
  faq?: { q: string; a: string }[];
}

/** Content of the /{lang}/games/{slug} detail page. */
export interface GamePage {
  /** H1, defaults to `name`. */
  title?: L;
  /** Small pill next to the title. */
  pill?: L;
  /** <title> for search results (≤ 60 chars, sent without " | Goriant"); defaults to `title`/`name`. */
  seoTitle?: L;
  /** Meta description (140–160 chars); defaults to `desc`. */
  seoDesc?: L;
  /** Small print under the Play button. */
  playNote?: L;
  /** One line under the H1 with the main keyword. */
  tagline?: L;
  intro: L;
  /** Heading above the feature list (default: "Key features & status"). */
  featuresTitle?: L;
  features: { en: string[]; vi: string[] };
  preview: Preview;
  /** Label of the devlog button (default: "View devlog →"). */
  devlogLabel?: L;
  /** Extra outbound button shown above the preview (e.g. a YouTube video). */
  extraLink?: { href: string; label: L };
  /** Small print under the buttons. */
  footnote?: L;
  /** Long-form guide under the preview: how to play, modes, FAQ… */
  guide?: { en: GuideSection[]; vi: GuideSection[] };
}

/** Content of the /{lang}/games/{slug}/play page. */
export interface GamePlay {
  /** iframe src: a /games/... path or an external URL. */
  src: string;
  title: L;
  intro: L;
  /** Extra hint appended under the frame. */
  note?: L;
  /** Show an "Open in new tab" button. */
  newTab?: boolean;
  /** The game reads a co-op room code from `?room=`: adds "Play with a friend" and an invite link on the play page. */
  rooms?: boolean;
}

export interface Game {
  slug: string;
  name: { en: string; vi: string };
  desc: { en: string; vi: string };
  categories: Category[];
  /** Genres for structured data (default: derived from `categories`). */
  genres?: string[];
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
  /** Colour theme of the detail page. */
  accent?: Accent;
  page?: GamePage;
  play?: GamePlay;
  /** Devlog page: lists posts whose frontmatter `game` equals `key`. */
  devlog?: { key: string; title?: L; intro: L };
  /** Store / portal pages of this game, shown as buttons on its detail page. */
  stores?: Partial<Record<Store, string>>;
  /** In-game cosmetic shop (T1.4). `live: false` shows "coming soon" + follow. */
  shop?: { live: boolean; terms: string; items: L };
  /** Raster social preview (1200×630 JPG/PNG); `image` is used on the site, and an SVG can't be a share image. */
  ogImage?: string;
  /** Gameplay screenshot (JPG/PNG) for structured data. */
  screenshot?: string;
  /** Players per session, for structured data (`playMode`, `numberOfPlayers`). */
  players?: { min: number; max: number };
  /** YouTube trailer: embedded on the detail page and sent as schema.org `trailer` (VideoObject). */
  trailer?: { youtubeId: string; uploadDate: string; title: L; description: L };
}

export const games: Game[] = [
  {
    slug: "kien-oi",
    name: { en: "Kiến Ơi!", vi: "Kiến Ơi!" },
    desc: {
      en: "An ant-colony strategy game for kids. Draw a scent trail and the whole colony follows it: gather food, raise an army and take on rival nests.",
      vi: "Game chiến thuật nuôi kiến cho trẻ em. Vẽ một đường mùi, cả đàn kiến đi theo: tha thức ăn, nuôi quân và đấu với các tổ khác.",
    },
    categories: ["strategy"],
    badge: "new",
    image: "/images/kien-oi.jpg",
    engine: "TypeScript + Canvas 2D",
    playable: true,
    date: "2027-01-02",
    accent: "amber",
    ogImage: "/images/kien-oi-og.jpg",
    screenshot: "/images/kien-oi-screenshot.jpg",
    players: { min: 1, max: 1 },
    page: {
      pill: { en: "STRATEGY · ANT COLONY", vi: "CHIẾN THUẬT · NUÔI KIẾN" },
      seoTitle: {
        en: "Kiến Ơi! — Free Ant Colony Strategy Game for Kids",
        vi: "Kiến Ơi! — Game Nuôi Kiến Chiến Thuật Cho Trẻ Em",
      },
      seoDesc: {
        en: "Play Kiến Ơi! free in your browser: an ant colony strategy game for kids 8-13. Draw scent trails, gather food, hatch ants and beat rival nests. No download.",
        vi: "Chơi Kiến Ơi! miễn phí trên trình duyệt: game nuôi kiến chiến thuật cho trẻ 8-13 tuổi. Vẽ đường mùi, tha thức ăn, ấp kiến và đấu với tổ khác. Không cần tải.",
      },
      tagline: {
        en: "Free ant colony strategy game for kids — play in your browser",
        vi: "Game nuôi kiến chiến thuật cho trẻ em — chơi miễn phí trên trình duyệt",
      },
      guide: kienOiGuide,
      intro: {
        en: "Draw a line on the ground and your ants follow it. Kiến Ơi! (“Hey, ants!”) is a small strategy game about looking after a nest: send workers for food, hatch soldiers and acid spitters, then find a clever way around to the nest next door.",
        vi: "Vẽ một đường trên mặt đất, đàn kiến sẽ đi theo. Kiến Ơi! là game chiến thuật nhỏ về việc chăm một tổ kiến: gửi kiến thợ đi kiếm ăn, ấp kiến lính và kiến axit, rồi tìm đường vòng thật khéo sang tổ bên cạnh.",
      },
      features: {
        en: [
          "First playable version, in English and Vietnamese",
          "Draw scent trails with a mouse or a finger",
          "Three kinds of ants: workers, soldiers and acid spitters",
          "One or two rival nests, three difficulty levels",
          "Three nest upgrades, and a new map whenever you want",
        ],
        vi: [
          "Bản chơi được đầu tiên, có tiếng Việt và tiếng Anh",
          "Vẽ đường mùi bằng chuột hoặc ngón tay",
          "Ba loại kiến: kiến thợ, kiến lính và kiến axit",
          "Đấu với một hoặc hai tổ, ba mức độ khó",
          "Ba hướng nâng cấp tổ, đổi bản đồ mới bất cứ lúc nào",
        ],
      },
      preview: {
        kind: "image",
        label: { en: "Gameplay", vi: "Gameplay" },
        src: "/images/kien-oi.jpg",
        width: 1280,
        height: 720,
        alt: {
          en: "Kiến Ơi! gameplay: blue ants follow a glowing trail to attack the yellow nest while a line of red ants marches toward the blue nest",
          vi: "Gameplay Kiến Ơi!: kiến xanh đi theo đường mùi sáng tới đánh tổ vàng, trong khi một hàng kiến đỏ đang kéo về tổ xanh",
        },
      },
    },
    play: {
      src: "/games/KienOi/index.html",
      title: { en: "Play Kiến Ơi!", vi: "Chơi Kiến Ơi!" },
      intro: {
        en: "Drag from your nest to food to get started. On a phone, open it in a new tab for more room.",
        vi: "Kéo từ tổ của bạn tới chỗ có thức ăn để bắt đầu. Trên điện thoại, hãy mở tab mới cho rộng.",
      },
      newTab: true,
    },
    devlog: {
      key: "KienOi",
      title: { en: "Kiến Ơi!", vi: "Kiến Ơi!" },
      intro: {
        en: "Kiến Ơi! devlog: making an ant-colony strategy game for kids, from a drawing of a scent trail to a playable game.",
        vi: "Devlog Kiến Ơi!: làm game nuôi kiến chiến thuật cho trẻ em, từ bức vẽ một đường mùi tới bản chơi được.",
      },
    },
  },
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
    image: "/images/hearth.svg",
    playable: true,
    date: "2026-11-26T08:13",
    accent: "amber",
    page: {
      pill: { en: "STRATEGY · BUILD & BATTLE", vi: "CHIẾN THUẬT · XÂY DỰNG & CHIẾN ĐẤU" },
      seoTitle: {
        en: "Hearth — Kingdom Building Strategy Game in Your Browser",
        vi: "Hearth — Game Chiến Thuật Xây Vương Quốc Trên Trình Duyệt",
      },
      seoDesc: {
        en: "Play Hearth free in your browser: a kingdom-building strategy game. Build around the hearth fire, farm, train soldiers and archers, and fight off raiders.",
        vi: "Chơi Hearth miễn phí trên trình duyệt: game chiến thuật xây dựng vương quốc. Dựng nhà quanh ngọn lửa, làm nông trại, luyện lính, cung thủ và đánh lũ cướp.",
      },
      tagline: {
        en: "Free kingdom-building strategy game — play in your browser",
        vi: "Game chiến thuật xây vương quốc — chơi miễn phí trên trình duyệt",
      },
      guide: hearthGuide,
      intro: {
        en: "Hearth is a kingdom-building strategy game. Raise houses around the hearth fire, plant farms to feed your people, train soldiers and archers, then lead your army into battle against the raiders threatening your land.",
        vi: "Hearth là game chiến thuật xây dựng vương quốc. Dựng nhà quanh ngọn lửa quê hương, làm nông trại nuôi dân, huấn luyện lính giáo và cung thủ, rồi dẫn quân ra trận chống lại lũ cướp đang đe dọa vùng đất của bạn.",
      },
      features: {
        en: [
          "Playable Web Prototype",
          "Build houses, walls and a castle around the hearth",
          "Farm crops and raise livestock to grow your economy",
          "Train spearmen, archers and heroes in the barracks",
          "Battle raider hordes to defend and expand your realm",
        ],
        vi: [
          "Bản Web đã chơi được (Web Prototype)",
          "Xây nhà, tường thành và lâu đài quanh ngọn lửa",
          "Trồng trọt, chăn nuôi để phát triển kinh tế",
          "Huấn luyện lính giáo, cung thủ và anh hùng trong doanh trại",
          "Chiến đấu với lũ cướp để bảo vệ và mở rộng lãnh thổ",
        ],
      },
      preview: {
        kind: "image",
        label: { en: "Artwork", vi: "Tranh minh họa" },
        src: "/images/hearth.svg",
        alt: {
          en: "Hearth artwork: a glowing castle village with farms and a windmill at sunset, while a knight commander leads soldiers and archers against horned raiders",
          vi: "Tranh Hearth: ngôi làng lâu đài rực sáng với nông trại và cối xay gió lúc hoàng hôn, hiệp sĩ chỉ huy dẫn lính và cung thủ đánh lũ cướp sừng",
        },
      },
    },
    play: {
      src: "https://hearth.goriant.com",
      title: { en: "Play Hearth (Web Version)", vi: "Chơi Hearth (Bản Web)" },
      intro: {
        en: "Build your village, grow your farms, train your army and defend the hearth.",
        vi: "Xây làng, trồng trọt, huấn luyện quân đội và bảo vệ ngọn lửa quê hương.",
      },
    },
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
    image: "/images/echoes-of-memory.svg",
    playable: true,
    date: "2026-11-26T07:59",
    accent: "violet",
    page: {
      pill: { en: "RPG · RECOVER THE PAST", vi: "RPG · TÌM LẠI KÝ ỨC" },
      seoTitle: {
        en: "Echoes of Memory — Free Story RPG in Your Browser",
        vi: "Echoes of Memory — Game Nhập Vai Cốt Truyện Miễn Phí",
      },
      seoDesc: {
        en: "Play Echoes of Memory free in your browser: a story-driven RPG with turn-based combat. Explore a dreamlike world and collect memory fragments to uncover your past.",
        vi: "Chơi Echoes of Memory miễn phí trên trình duyệt: game nhập vai cốt truyện, đánh theo lượt. Khám phá thế giới như mơ, thu thập mảnh ký ức để tìm lại quá khứ.",
      },
      tagline: {
        en: "Free story-driven RPG — play in your browser",
        vi: "Game nhập vai cốt truyện — chơi miễn phí trên trình duyệt",
      },
      guide: echoesGuide,
      intro: {
        en: "Echoes of Memory is a role-playing game about rediscovering what was lost. Wander through a dreamlike world, speak with the people you once knew, and piece together forgotten memories one fragment at a time.",
        vi: "Echoes of Memory là game nhập vai về hành trình tìm lại những điều đã mất. Lang thang qua một thế giới như trong mơ, trò chuyện với những người bạn từng quen biết và ghép lại từng mảnh ký ức đã bị lãng quên.",
      },
      features: {
        en: [
          "Playable Web Prototype",
          "Turn-based RPG combat and exploration",
          "Memory fragments: collect them to uncover the story",
          "A dreamlike world shaped by what the hero remembers",
        ],
        vi: [
          "Bản Web đã chơi được (Web Prototype)",
          "Chiến đấu theo lượt và khám phá thế giới",
          "Mảnh ký ức: thu thập để khám phá câu chuyện",
          "Thế giới trong mơ được định hình bởi những gì nhân vật còn nhớ",
        ],
      },
      preview: {
        kind: "image",
        label: { en: "Artwork", vi: "Tranh minh họa" },
        src: "/images/echoes-of-memory.svg",
        alt: {
          en: "Echoes of Memory artwork: a lone wanderer with a lantern walks a glowing path beneath a giant crystal tree, while memory fragments float in a twilight sky",
          vi: "Tranh Echoes of Memory: một người lữ hành cầm đèn lồng bước trên con đường phát sáng dưới cây pha lê khổng lồ, các mảnh ký ức trôi trên bầu trời chạng vạng",
        },
      },
    },
    play: {
      src: "https://rpg.goriant.com",
      title: { en: "Play Echoes of Memory (Web Version)", vi: "Chơi Echoes of Memory (Bản Web)" },
      intro: {
        en: "Wander, talk and uncover your forgotten past. Your memories are waiting to be found.",
        vi: "Lang thang, trò chuyện và khám phá quá khứ đã bị lãng quên. Những ký ức của bạn đang chờ được tìm lại.",
      },
    },
  },
  {
    slug: "neon-survivor",
    name: { en: "Neon Survivor", vi: "Neon Survivor" },
    desc: {
      en: "A co-op cyber action survival game. Battle endless swarms solo or link up with teammates using the Laser Tether!",
      vi: "Game hành động sinh tồn phong cách Cyber hỗ trợ Solo & Co-op. Kết nối tia Laser Tether cùng đồng đội để càn quét bầy quái vật!",
    },
    categories: ["action"],
    genres: ["Action", "Bullet heaven", "Roguelite", "Shooter"],
    badge: "hot",
    featured: true,
    image: "/images/neon-survivor.svg?v=2",
    engine: "Phaser 3 + Cloudflare Workers",
    playable: true,
    date: "2026-11-07T14:20",
    accent: "cyan",
    // A splash on itch.io that sends players here (no game code on itch).
    stores: { itch: "https://mrkingdom75.itch.io/neon-survivor" },
    // 60 s trailer made by goriant-tasty-twin/neon-survivor/store/trailer/ (bot gameplay, music in code). Devlog #4.
    trailer: {
      youtubeId: "tSVV6YcUsZY",
      uploadDate: "2026-12-16",
      title: { en: "Neon Survivor trailer", vi: "Trailer Neon Survivor" },
      description: {
        en: "60 seconds of Neon Survivor: endless cyber swarms, 4-player co-op with the Laser Tether, Fire, Ice and Volt elemental reactions and colossal bosses. Free in your browser, on PC or phone.",
        vi: "60 giây Neon Survivor: bầy quái cyber bất tận, co-op 4 người với tia Laser Tether, phản ứng nguyên tố Lửa, Băng, Điện và những con boss khổng lồ. Chơi miễn phí trên trình duyệt, PC hay điện thoại.",
      },
    },
    // seo-task.md S0.3/S0.4: made by scripts/neon-seo-assets.mjs from the gameplay GIF.
    ogImage: "/images/neon-survivor-og.jpg",
    screenshot: "/images/neon-survivor-screenshot.jpg",
    players: { min: 1, max: 4 },
    page: {
      pill: { en: "CO-OP BULLET HEAVEN", vi: "BẮN QUÁI CO-OP" },
      // seo-task.md S0.1/S0.2: keywords "neon survivor co-op / online / browser game", "game bắn quái co-op online".
      seoTitle: {
        en: "Neon Survivor — Free Co-op Bullet Heaven Game Online",
        vi: "Neon Survivor — Game Bắn Quái Co-op Online Miễn Phí",
      },
      seoDesc: {
        en: "Play Neon Survivor online free: a co-op bullet heaven browser game. Link a laser tether with friends and shred endless cyber swarms. No download, works on mobile.",
        vi: "Chơi Neon Survivor online miễn phí trên trình duyệt: game bắn quái sinh tồn co-op, nối tia laser cùng bạn bè càn quét bầy quái vô tận. Không cần tải, chơi được trên điện thoại.",
      },
      guide: neonSurvivorGuide,
      playNote: {
        en: "No download · No sign-up · Works on your phone",
        vi: "Không cần tải · Không cần đăng ký · Chơi được trên điện thoại",
      },
      tagline: {
        en: "Free online co-op bullet heaven — play in your browser",
        vi: "Game bắn quái co-op online — chơi ngay trên trình duyệt",
      },
      intro: {
        en: "Neon Survivor is a free co-op bullet heaven browser game: a fast-paced cyber roguelite where you survive endless swarms solo with an AI Wingman, or team up in real-time online co-op rooms of up to 4 players and link a Laser Tether to shred everything in between. No download, works on desktop and mobile.",
        vi: "Neon Survivor là game bắn quái sinh tồn co-op chơi online miễn phí trên trình duyệt: roguelite phong cách cyber, chiến đấu với bầy quái vô tận ở chế độ Solo cùng AI Wingman, hoặc lập phòng co-op thời gian thực tối đa 4 người và nối tia Laser Tether càn quét kẻ địch. Không cần tải, chơi được trên máy tính và điện thoại.",
      },
      features: {
        en: [
          "Playable Web Prototype (Solo & Real-time Co-op Multiplayer)",
          "Laser Tether mechanic — link up with teammates to slice through swarms",
          "Cyber weapons, elemental reactions (Fire, Ice, Lightning) & Overclock nodes",
          "Intense Boss encounters & endless swarm survival",
          "Powered by Phaser 3 & Cloudflare Workers",
        ],
        vi: [
          "Bản Web đã chơi được (Hỗ trợ cả Solo & Co-op Multiplayer qua mã phòng)",
          "Cơ chế Laser Tether — lại gần đồng đội để nối tia laser càn quét kẻ địch",
          "Hệ thống vũ khí Cyber, hiệu ứng nguyên tố (Lửa, Băng, Điện) & trạm Overclock",
          "Đấu Boss kịch tính và sinh tồn trước các đợt Swarm dồn dập",
          "Xây dựng với Phaser 3 & triển khai trên Cloudflare Workers",
        ],
      },
      preview: {
        kind: "image",
        label: { en: "Gameplay", vi: "Gameplay" },
        src: "/images/neon-survivor-gameplay.gif",
        webp: "/images/neon-survivor-gameplay.webp",
        // ~300 KB instead of the 2.2 MB GIF / 1.3 MB WebP (encoded from the GIF with ffmpeg: VP9 crf 48, H.264 crf 31)
        video: {
          webm: "/images/neon-survivor-gameplay.webm",
          mp4: "/images/neon-survivor-gameplay.mp4",
          poster: "/images/neon-survivor-gameplay-poster.jpg",
        },
        width: 600,
        height: 375,
        alt: {
          en: "Neon Survivor co-op gameplay: two players linked by a laser tether fight a cyber swarm in the browser, with level-up and elemental reaction pop-ups",
          vi: "Gameplay Neon Survivor co-op: hai người chơi nối tia laser bắn quái trên trình duyệt, kèm hiệu ứng lên cấp và phản ứng nguyên tố",
        },
      },
    },
    play: {
      src: "https://neon.goriant.com",
      rooms: true,
      title: { en: "Play Neon Survivor (Web And Mobile Version)", vi: "Chơi Neon Survivor (Web Prototype)" },
      intro: {
        en: "Survive the cyber swarm solo or connect with a friend in Co-op mode! Stay close to your teammate to activate the Laser Tether.",
        vi: "Sinh tồn trước bầy đàn Cyber ở chế độ Solo hoặc kết nối cùng bạn bè qua mã phòng Co-op! Lại gần đồng đội để kích hoạt tia Laser Tether.",
      },
    },
    devlog: {
      key: "Neon Survivor",
      intro: {
        en: "Neon Survivor devlog: how a free co-op bullet heaven browser game is built, from Phaser 3 and online co-op rooms to the trailer and shipping on game portals.",
        vi: "Devlog Neon Survivor: hành trình làm game bắn quái co-op chơi trên trình duyệt, từ Phaser 3, phòng co-op online tới trailer và đưa game lên các cổng game.",
      },
    },
    // Flip `live` to true once NeonShop is on Ronin mainnet with SHOP_ENABLED=1 (neon-survivor shop-task.md S6.4).
    // At the same time set NEON_SHOP_LIVE=1 in /etc/goriant-api.env: it tells Neon players with a wallet, once.
    shop: {
      live: false,
      terms: "legal/neon-shop-terms",
      items: {
        en: "Drone skins, skill skins, trails, kill effects, titles and name frames. Cosmetic only: they never change your stats.",
        vi: "Skin drone, skin chiêu, vệt đuôi, hiệu ứng diệt quái, danh hiệu và khung tên. Chỉ để trang trí, không bao giờ tăng chỉ số.",
      },
    },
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
    accent: "purple",
    page: {
      title: { en: "AlcheCode TD (The Alchemist)", vi: "Nhà Giả Kim (AlcheCode TD)" },
      pill: { en: "TOWER DEFENSE & GLOBAL CODEX", vi: "TOWER DEFENSE & GLOBAL CODEX" },
      seoTitle: {
        en: "AlcheCode TD — Alchemy Tower Defense Game Online Free",
        vi: "Nhà Giả Kim — Game Thủ Thành Giả Kim Online Miễn Phí",
      },
      seoDesc: {
        en: "Play AlcheCode TD free in your browser: an alchemy tower defense game. Fuse 2–3 elements into mutated towers, fight as the Alchemist and claim recipes in the Global Codex.",
        vi: "Chơi Nhà Giả Kim (AlcheCode TD) miễn phí trên trình duyệt: game thủ thành giả kim. Hợp nhất 2–3 nguyên tố thành tháp đột biến, điều khiển tướng và ghi tên vào Sách Đồ Giám.",
      },
      tagline: {
        en: "Free alchemy tower defense — play in your browser",
        vi: "Game thủ thành giả kim — chơi miễn phí trên trình duyệt",
      },
      guide: alchecodeGuide,
      intro: {
        en: "AlcheCode TD (Nhà Giả Kim) is an Alchemy Tower Defense & Action RPG hybrid built with Phaser 3 & Cloudflare Workers. Fuse 2–3 base elements in the Alchemy Cauldron to craft mutated towers, control your Alchemist hero on the battlefield, and immortalize your discoveries in the Global Codex!",
        vi: "Nhà Giả Kim (AlcheCode TD) là tựa game Thủ Thành kết hợp Giả Kim Thuật và điều khiển Tướng trực tiếp (Action RPG + Tower Defense) được xây dựng bằng Phaser 3 & Cloudflare Workers. Pha chế 2–3 nguyên tố trong Lò Giả Kim để đúc ra hàng chục Tháp Đột Biến và ghi danh vào Sách Đồ Giám Toàn Cầu!",
      },
      features: {
        en: [
          "Elemental Fusion Cauldron — combine 2–3 elements to brew mutated Alchemy Towers",
          "Cloudflare Global Codex — permanently records the first Alchemist to discover each recipe",
          "Direct Alchemist Hero control (WASD move, Dash, Overload skill & Level-up Perks)",
          "Monster Essence drops that discount 100% of elemental crafting costs",
          "Boss Arch-Chimera summons & live Global Leaderboard",
        ],
        vi: [
          "Lò Hợp Nhất Nguyên Tố — kết hợp 2–3 nguyên tố để đúc Tháp Giả Kim đột biến",
          "Sách Đồ Giám Toàn Cầu (Cloudflare Global Codex) — lưu tên Nhà Giả Kim đầu tiên tìm ra công thức mới",
          "Điều khiển Nhà Giả Kim trực tiếp trên bản đồ (WASD, Tốc biến, Quá Tải & chọn Perk khi lên cấp)",
          "Hệ thống Tinh Chất rơi từ quái giúp giảm 100% phí nguyên liệu pha chế",
          "Triệu hồi Boss Arch-Chimera & Bảng Xếp Hạng Toàn Cầu trực tuyến",
        ],
      },
      preview: {
        kind: "art",
        emoji: "⚗️",
        title: { en: "ALCHECODE TD — THE ALCHEMIST", vi: "NHÀ GIẢ KIM — ALCHECODE TD" },
        subtitle: {
          en: "Alchemy Tower Defense & Global Codex",
          vi: "Lò Giả Kim Thủ Thành & Sách Đồ Giám Toàn Cầu",
        },
      },
    },
    play: {
      src: "https://alchecode-td.lamle.workers.dev",
      newTab: true,
      title: {
        en: "Play AlcheCode TD — The Alchemist (Web Prototype)",
        vi: "Chơi Nhà Giả Kim — AlcheCode TD (Web Prototype)",
      },
      intro: {
        en: "Combine 2–3 elements in the Alchemy Cauldron to brew mutated towers, control your Alchemist with WASD/Space/E, and unlock recipes in the Global Codex!",
        vi: "Pha chế 2–3 nguyên tố trong Lò Giả Kim để đúc Tháp Đột Biến, điều khiển Nhà Giả Kim bằng WASD/Space/E và khám phá Sách Đồ Giám Toàn Cầu!",
      },
      note: {
        en: "Fullscreen mode is recommended for the best Alchemy Workshop experience.",
        vi: "Khuyên dùng chế độ Toàn màn hình để trải nghiệm đầy đủ giao diện Lò Giả Kim.",
      },
    },
    devlog: {
      key: "AlcheCode TD",
      title: { en: "AlcheCode TD (The Alchemist)", vi: "Nhà Giả Kim (AlcheCode TD)" },
      intro: {
        en: "AlcheCode TD devlog: building an alchemy tower defense game in Phaser 3, with elemental tower fusion, a playable hero and a Global Codex on Cloudflare Workers.",
        vi: "Devlog Nhà Giả Kim (AlcheCode TD): làm game thủ thành giả kim bằng Phaser 3, với lò hợp nhất nguyên tố, tướng điều khiển trực tiếp và Sách Đồ Giám trên Cloudflare Workers.",
      },
    },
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
    accent: "green",
    stores: { itch: "https://mrkingdom75.itch.io/snake-3d" },
    // web-seo-task.md W1.6: made by scripts/game-seo-assets.mjs from the gameplay GIF.
    ogImage: "/images/snake-3d-og.jpg",
    screenshot: "/images/snake-3d-screenshot.jpg",
    players: { min: 1, max: 1 },
    page: {
      title: { en: "Snake 3D", vi: "Snake 3D" },
      pill: { en: "ARCADE · CLASSIC SNAKE IN 3D", vi: "ARCADE · RẮN SĂN MỒI 3D" },
      seoTitle: {
        en: "Snake 3D — Play the Classic Snake Game in 3D Online Free",
        vi: "Snake 3D — Game Rắn Săn Mồi 3D Chơi Online Miễn Phí",
      },
      seoDesc: {
        en: "Play Snake 3D online free: the classic snake game on a neon 3D board. Eat, grow and beat your high score in your browser. No download, works on mobile with swipe.",
        vi: "Chơi Snake 3D online miễn phí: game rắn săn mồi kinh điển trên bàn chơi 3D neon. Ăn mồi, lớn dần, phá kỷ lục ngay trên trình duyệt. Không cần tải, chơi được trên điện thoại.",
      },
      tagline: {
        en: "The classic snake game in 3D — free in your browser",
        vi: "Game rắn săn mồi kinh điển phiên bản 3D — chơi miễn phí trên trình duyệt",
      },
      intro: {
        en: "Snake 3D is a free 3D snake game you play in your browser: the classic rules on a glowing neon board, built with Three.js. Steer with the arrow keys, WASD or a swipe, eat the food, grow longer and try not to crash into the walls or your own tail. No download, works on desktop and mobile.",
        vi: "Snake 3D là game rắn săn mồi 3D chơi miễn phí trên trình duyệt: luật chơi kinh điển trên bàn chơi neon phát sáng, làm bằng Three.js. Điều khiển bằng phím mũi tên, WASD hoặc vuốt màn hình, ăn mồi, lớn dần và đừng đâm vào tường hay vào chính đuôi mình. Không cần tải, chơi được trên máy tính và điện thoại.",
      },
      guide: snake3dGuide,
      featuresTitle: { en: "Current status", vi: "Trạng thái hiện tại" },
      features: {
        en: [
          "Playable web prototype",
          "3D environment with Three.js",
          "Classic snake mechanics in 3D space",
        ],
        vi: [
          "Prototype web đã chơi được",
          "Môi trường 3D với Three.js",
          "Cơ chế rắn săn mồi cổ điển trong không gian 3D",
        ],
      },
      preview: {
        kind: "image",
        label: { en: "Gameplay", vi: "Gameplay" },
        src: "/images/snake-3d-gameplay.gif",
        webp: "/images/snake-3d-gameplay.webp",
        width: 600,
        height: 338,
        alt: {
          en: "Snake 3D gameplay: a pink block snake grows as it eats glowing food on a neon 3D grid",
          vi: "Gameplay Snake 3D: con rắn khối hồng lớn dần khi ăn mồi phát sáng trên lưới 3D neon",
        },
      },
    },
    play: {
      src: "/games/Snake3D/index.html",
      title: { en: "Play Snake 3D Online", vi: "Chơi Snake 3D Online" },
      intro: {
        en: "This is the web version built with Three.js. Desktop is recommended for the best experience.",
        vi: "Đây là bản build Web bằng Three.js. Khuyến nghị chơi trên desktop để có trải nghiệm tốt nhất.",
      },
    },
    devlog: {
      key: "Snake3D",
      title: { en: "Snake 3D", vi: "Snake 3D" },
      intro: {
        en: "Snake 3D devlog: building a 3D snake game in Three.js, from the first prototype to adding sound and a camera that frames the whole board on every screen.",
        vi: "Devlog Snake 3D: làm game rắn săn mồi 3D bằng Three.js, từ bản prototype đầu tiên tới thêm âm thanh và camera tự canh trọn bàn chơi trên mọi màn hình.",
      },
    },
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
    accent: "pink",
    ogImage: "/images/juice-fruit-og.jpg",
    screenshot: "/images/juice-fruit-screenshot.jpg",
    players: { min: 1, max: 1 },
    page: {
      pill: { en: "PUZZLE · MEMORY MATCH", vi: "GIẢI ĐỐ · LẬT HÌNH" },
      seoTitle: {
        en: "Juice Fruit — Free Memory Card Matching Game Online",
        vi: "Juice Fruit — Game Lật Hình Luyện Trí Nhớ Miễn Phí",
      },
      seoDesc: {
        en: "Play Juice Fruit online free: a card-flip memory matching game. Find the fruit and fish pairs before the timer runs out. No download, works on phones and tablets.",
        vi: "Chơi Juice Fruit online miễn phí: game lật hình luyện trí nhớ. Tìm các cặp trái cây và cá giống nhau trước khi hết giờ. Không cần tải, chơi được trên điện thoại.",
      },
      tagline: {
        en: "Free memory matching game — play in your browser",
        vi: "Game lật hình luyện trí nhớ — chơi miễn phí trên trình duyệt",
      },
      guide: juiceFruitGuide,
      intro: {
        en: "Juice Fruit is a fun memory-matching game built with Phaser 3. Flip card pairs, match fruits and fishes, and test your memory skills!",
        vi: "Juice Fruit là game lật thẻ luyện trí nhớ vui nhộn được xây dựng bằng Phaser 3. Lật tìm các cặp hình trái cây và cá giống nhau trước khi hết giờ!",
      },
      featuresTitle: { en: "Current status", vi: "Trạng thái hiện tại" },
      features: {
        en: [
          "Playable web prototype",
          "Multiple card themes (Fruits & Fishes)",
          "Sound effects and timer challenge",
        ],
        vi: [
          "Bản prototype đã chơi được trên Web",
          "Nhiều chủ đề thẻ bài (Trái cây & Cá)",
          "Hiệu ứng âm thanh và thử thách tính giờ",
        ],
      },
      preview: {
        kind: "image",
        src: "/images/juice-fruit-game.jpg",
        alt: {
          en: "Juice Fruit gameplay: a grid of face-down cards with matched fruit pairs turned up, in a memory matching game",
          vi: "Gameplay Juice Fruit: lưới thẻ úp với các cặp trái cây đã lật trúng, game lật hình luyện trí nhớ",
        },
      },
    },
    play: {
      src: "/games/JuiceFruite/index.html",
      title: { en: "Play Juice Fruit (Web Prototype)", vi: "Chơi Juice Fruit (Web Prototype)" },
      intro: {
        en: "This is the web version built with Phaser 3. Flip matching card pairs before time runs out!",
        vi: "Đây là phiên bản Web được xây dựng bằng Phaser 3. Lật các cặp thẻ giống nhau trước khi hết thời gian!",
      },
    },
    devlog: {
      key: "Juice Fruit",
      intro: {
        en: "Juice Fruit devlog: making a simple card-flip memory matching game with Phaser 3, with fruit and fish card sets, levels and a countdown timer.",
        vi: "Devlog Juice Fruit: làm game lật hình luyện trí nhớ đơn giản bằng Phaser 3, với bộ thẻ trái cây và cá, nhiều màn chơi và đồng hồ đếm ngược.",
      },
    },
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
    accent: "purple",
    ogImage: "/images/maze-escape-og.jpg",
    screenshot: "/images/maze-escape-screenshot.jpg",
    players: { min: 1, max: 1 },
    page: {
      title: { en: "Maze Escape", vi: "Maze Escape" },
      pill: { en: "MAZE · TOP-DOWN", vi: "MÊ CUNG · GÓC NHÌN TRÊN XUỐNG" },
      seoTitle: {
        en: "Maze Escape — Free Online Maze Game in Your Browser",
        vi: "Maze Escape — Game Mê Cung Online Miễn Phí",
      },
      seoDesc: {
        en: "Play Maze Escape online free: a top-down maze game made in Godot. Dodge patrolling enemies, find the treasure, survive the Fog of War and escape. No download.",
        vi: "Chơi Maze Escape online miễn phí: game mê cung góc nhìn từ trên xuống làm bằng Godot. Né kẻ địch tuần tra, tìm kho báu, vượt sương mù Fog of War và thoát ra.",
      },
      tagline: {
        en: "Free top-down maze game — play in your browser",
        vi: "Game mê cung góc nhìn từ trên xuống — chơi miễn phí trên trình duyệt",
      },
      intro: {
        en: "Maze Escape is a free top-down maze game you play in your browser. Explore each maze, time your moves around patrolling enemies, find the treasure and get out before you run out of lives. Later levels hide the maze under a Fog of War, and Difficult mode raises the stakes.",
        vi: "Maze Escape là game mê cung góc nhìn từ trên xuống, chơi miễn phí trên trình duyệt. Khám phá từng mê cung, canh thời điểm để né kẻ địch đang tuần tra, tìm kho báu và thoát ra trước khi hết mạng. Các màn sau che mê cung bằng sương mù Fog of War, còn chế độ Khó thì thử thách hơn nhiều.",
      },
      guide: mazeEscapeGuide,
      featuresTitle: { en: "Current status", vi: "Trạng thái hiện tại" },
      features: {
        en: [
          "Playable prototype",
          "Multiple enemy types with different behaviors",
          "Difficulty and pacing are being refined",
        ],
        vi: [
          "Prototype đã chơi được",
          "Nhiều loại kẻ địch với hành vi khác nhau",
          "Đang tinh chỉnh độ khó và pacing",
        ],
      },
      preview: {
        kind: "image",
        label: { en: "Gameplay", vi: "Gameplay" },
        src: "/images/maze-escape.png",
        alt: {
          en: "Maze Escape gameplay: a top-down maze built from tiles, with the player, patrolling enemies and the treasure",
          vi: "Gameplay Maze Escape: mê cung nhìn từ trên xuống dựng bằng tile, có người chơi, kẻ địch tuần tra và kho báu",
        },
      },
    },
    play: {
      src: "/games/Maze/index.html",
      title: { en: "Play Maze Escape Online", vi: "Chơi Maze Escape Online" },
      intro: {
        en: "This is the Web build exported from Godot (HTML5). Desktop is recommended. Mobile browsers may be unstable.",
        vi: "Đây là bản build Web từ Godot (HTML5). Khuyến nghị chơi trên desktop. Mobile browser có thể không ổn định.",
      },
    },
    devlog: {
      key: "Maze Escape",
      title: { en: "Maze Escape", vi: "Maze Escape" },
      intro: {
        en: "Maze Escape devlog: building a top-down maze game in Godot 4 from scratch, from the first prototype to TileMap levels, Fog of War, Difficult mode and the HUD.",
        vi: "Devlog Maze Escape: tự làm game mê cung góc nhìn từ trên xuống bằng Godot 4 từ con số 0, từ prototype đầu tiên tới màn chơi TileMap, Fog of War, chế độ Khó và HUD.",
      },
    },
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
    accent: "orange",
    page: {
      intro: {
        en: "A SimCity-inspired city-building game built with Phaser 3. Place roads, zones, and buildings to grow your own city from scratch!",
        vi: "Game xây dựng thành phố lấy cảm hứng từ SimCity, xây dựng bằng Phaser 3. Đặt đường, phân khu và xây công trình để phát triển thành phố của riêng bạn!",
      },
      featuresTitle: { en: "Features", vi: "Tính năng" },
      features: {
        en: [
          "Isometric grid map with Phaser 3",
          "Road & zone placement system",
          "Building construction & upgrades",
          "AI-generated isometric art",
        ],
        vi: [
          "Bản đồ lưới isometric với Phaser 3",
          "Hệ thống đặt đường & phân khu",
          "Xây dựng & nâng cấp công trình",
          "Đồ hoạ isometric tạo bằng AI",
        ],
      },
      preview: { kind: "iframe", src: "https://your-city.goriant.com" },
    },
    play: {
      src: "https://your-city.goriant.com",
      title: { en: "Play Your City", vi: "Chơi Your City" },
      intro: {
        en: "Build your dream city in this SimCity-inspired browser game. Desktop is recommended for the best experience.",
        vi: "Xây dựng thành phố mơ ước trong game xây dựng trên trình duyệt. Nên chơi trên máy tính để có trải nghiệm tốt nhất.",
      },
    },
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
    accent: "purple",
    page: {
      intro: {
        en: "Sprint Hero is a fast-paced game whose rules revolve around reflexes and split-second observation. It is an indie project shared on Goriant as part of a community game series.",
        vi: "Sprint Hero là một game tốc độ cao, nơi luật chơi được xây dựng xoay quanh phản xạ và khả năng quan sát trong tích tắc. Đây là một dự án indie được chia sẻ lại trên Goriant như một phần của series game cộng đồng.",
      },
      featuresTitle: { en: "The story behind it", vi: "Câu chuyện phía sau" },
      features: {
        en: [],
        vi: [
          "Game được làm từ con số 0, không dùng Unity hay engine sẵn",
          "Luật chơi sinh ra từ quan sát thực tế (chạy, phản xạ, quyết định nhanh)",
          "Tác giả tự học vẽ asset dù không có nền tảng mỹ thuật",
          "Game hoàn thành nhưng bộc lộ giới hạn về chiều sâu gameplay",
        ],
      },
      devlogLabel: { en: "Read the dev story →", vi: "Đọc dev story →" },
      extraLink: {
        href: "https://www.youtube.com/watch?v=DQizFJ7mBK4",
        label: { en: "▶ Watch Gameplay", vi: "▶ Watch Gameplay" },
      },
      footnote: {
        en: "* Sprint Hero is a game by a friend in the indie community. Goriant shares it for the lessons and the honest game-making journey behind it.",
        vi: "* Sprint Hero là game của một người bạn trong cộng đồng indie. Goriant chia sẻ lại dự án này vì giá trị học hỏi và hành trình làm game chân thật phía sau nó.",
      },
      preview: {
        kind: "image",
        label: { en: "", vi: "" },
        src: "/images/sprint-hero-01.webp",
        alt: { en: "Sprint Hero gameplay preview", vi: "Sprint Hero gameplay preview" },
      },
    },
    devlog: {
      key: "Sprint Hero",
      intro: {
        en: "Sprint Hero dev story: how an indie developer built a fast-paced reflex game from scratch, with no engine, and what finishing it taught them about gameplay depth.",
        vi: "Câu chuyện làm Sprint Hero: một bạn indie tự làm game phản xạ tốc độ cao từ con số 0, không dùng engine, và bài học về chiều sâu gameplay sau khi hoàn thành game.",
      },
    },
  },
];

/** `h2`: row heading on the games hub, worded the way people search (web-seo-task.md W1.1). */
export const categories: { id: Category; icon: string; en: string; vi: string; h2: L }[] = [
  { id: "action", icon: "⚔️", en: "Action", vi: "Hành động", h2: { en: "Action games", vi: "Game hành động" } },
  { id: "puzzle", icon: "🧩", en: "Puzzle", vi: "Giải đố", h2: { en: "Puzzle games", vi: "Game giải đố" } },
  { id: "strategy", icon: "🏰", en: "Strategy", vi: "Chiến thuật", h2: { en: "Strategy & tower defense games", vi: "Game chiến thuật & thủ thành" } },
  { id: "rpg", icon: "📖", en: "RPG", vi: "Nhập vai", h2: { en: "RPG games", vi: "Game nhập vai" } },
];

/**
 * Tailwind classes per accent. Kept as full literal strings so Tailwind's
 * scanner picks them up.
 */
export const accents: Record<
  Accent,
  { pill: string; button: string; gradient: string; border: string; text: string; art: string }
> = {
  cyan: {
    pill: "bg-cyan-500/20 border-cyan-400/30 text-cyan-300",
    button: "bg-cyan-600 hover:bg-cyan-500",
    gradient: "from-cyan-500 to-blue-600 hover:from-blue-600 hover:to-cyan-500",
    border: "border-cyan-500/30",
    text: "text-cyan-300",
    art: "from-cyan-950/80 via-slate-900 to-fuchsia-950/80 shadow-[0_0_30px_rgba(0,243,255,0.15)]",
  },
  purple: {
    pill: "bg-purple-500/20 border-purple-400/30 text-purple-300",
    button: "bg-purple-600 hover:bg-purple-500",
    gradient: "from-purple-500 to-blue-500 hover:from-blue-500 hover:to-purple-500",
    border: "border-purple-500/30",
    text: "text-purple-300",
    art: "from-purple-950/80 via-slate-900 to-fuchsia-950/80 shadow-[0_0_30px_rgba(192,132,252,0.15)]",
  },
  violet: {
    pill: "bg-violet-500/20 border-violet-400/30 text-violet-200",
    button: "bg-violet-600 hover:bg-violet-500",
    gradient: "from-violet-500 to-indigo-600 hover:from-indigo-600 hover:to-violet-500",
    border: "border-violet-500/30",
    text: "text-violet-200",
    art: "from-violet-950/80 via-slate-900 to-indigo-950/80",
  },
  amber: {
    pill: "bg-amber-500/20 border-amber-400/30 text-amber-200",
    button: "bg-amber-600 hover:bg-amber-500",
    gradient: "from-amber-500 to-orange-500 hover:from-orange-500 hover:to-amber-500",
    border: "border-amber-500/30",
    text: "text-amber-200",
    art: "from-amber-950/80 via-slate-900 to-orange-950/80",
  },
  orange: {
    pill: "bg-orange-500/20 border-orange-400/30 text-orange-200",
    button: "bg-orange-600 hover:bg-orange-500",
    gradient: "from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400",
    border: "border-orange-500/30",
    text: "text-orange-200",
    art: "from-amber-900/40 to-orange-900/40",
  },
  pink: {
    pill: "bg-pink-500/20 border-pink-400/30 text-pink-200",
    button: "bg-pink-600 hover:bg-pink-500",
    gradient: "from-pink-500 to-rose-500 hover:from-rose-500 hover:to-pink-500",
    border: "border-pink-500/30",
    text: "text-pink-200",
    art: "from-pink-900/40 to-rose-900/40",
  },
  green: {
    pill: "bg-green-500/20 border-green-400/30 text-green-200",
    button: "bg-green-600 hover:bg-green-500",
    gradient: "from-green-500 to-teal-500 hover:from-teal-500 hover:to-green-500",
    border: "border-green-500/30",
    text: "text-green-300",
    art: "from-green-900/40 to-teal-900/40",
  },
};

export function gamesFor(lang: Lang): Game[] {
  return games
    .filter((g) => !g.langs || g.langs.includes(lang))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Games that get a /{lang}/games/{slug} detail page. */
export function pageGames(lang: Lang) {
  return gamesFor(lang).filter((g) => g.hasPage !== false && g.page);
}

export function hasLang(g: Game, lang: Lang) {
  return !g.langs || g.langs.includes(lang);
}

export function detailUrl(g: Game, lang: Lang): string | undefined {
  if (g.hasPage === false) return g.playUrl;
  return `/${lang}/games/${g.slug}/`;
}

export function isExternal(url: string) {
  return /^https?:\/\//.test(url);
}

/**
 * iframe sandbox for a game build. Cross-origin games (subdomains, workers.dev) get a sandbox that still keeps
 * their own origin (cookies to api.goriant.com, localStorage) but blocks top navigation of goriant.com.
 * Same-origin /games/... builds get none: they need same-origin storage, and allow-scripts + allow-same-origin
 * on a same-origin frame can remove its own sandbox, so it would protect nothing.
 */
const GAME_SANDBOX =
  "allow-scripts allow-same-origin allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-forms allow-modals allow-downloads allow-orientation-lock";
export function gameSandbox(src: string): string | undefined {
  return isExternal(src) ? GAME_SANDBOX : undefined;
}

/** Primary click target: play page if playable, else the detail page. */
export function primaryUrl(g: Game, lang: Lang) {
  if (g.playUrl) return g.playUrl;
  return g.playable ? `/${lang}/games/${g.slug}/play/` : (detailUrl(g, lang) ?? "#");
}

/** slug → display name, for client-side rendering (profiles, notifications). */
export function gameNames(lang: Lang): Record<string, string> {
  return Object.fromEntries(games.map((g) => [g.slug, g.page?.title?.[lang] ?? g.name[lang]]));
}
