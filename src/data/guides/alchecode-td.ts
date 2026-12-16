// AlcheCode TD guide on /{lang}/games/alchecode-td/ (web-seo-task.md W1.2).
// Facts come from AlcheCode TD devlog #1 and the play page text in games.ts (WASD / Space / E, 2–3 element fusion,
// Elemental Essences, Global Codex, Arch-Chimera boss, leaderboard). Update when the game changes.
// Keywords: "alchemy tower defense", "tower defense browser game", "game thủ thành online".
import type { GuideSection } from "../games.ts";

const en: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "How to play AlcheCode TD",
    body: [
      "AlcheCode TD mixes tower defense with an action hero. Waves of monsters march along the path, and you stop them two ways at once: by brewing towers in the Alchemy Cauldron and placing them on the map, and by fighting on the battlefield yourself as the Alchemist.",
      "Gain XP during a battle to level up, then pick 1 of 3 skill mutations (perks) to shape your build for the rest of the run.",
    ],
    table: {
      head: ["Action", "Key"],
      rows: [
        ["Move the Alchemist", "WASD"],
        ["Dash", "Space"],
        ["Overload (nova skill)", "E"],
        ["Brew and place towers", "Mouse, in the Alchemy Workshop panel"],
      ],
    },
  },
  {
    id: "alchemy",
    h2: "Alchemy: fuse 2–3 elements into mutated towers",
    body: [
      "Instead of buying a fixed list of towers, you combine 2 or 3 base elements in the cauldron. Each mix brews a different mutated tower, from Thermal Shock turrets up to Mythic-tier arcane constructs, and experimenting is half the fun.",
      "Slain monsters drop Elemental Essences. An essence makes that element free (100% discount) the next time you brew with it, so collect them before you try an expensive recipe.",
    ],
  },
  {
    id: "global-codex",
    h2: "The Global Codex: be the first to discover a recipe",
    body: [
      "Every recipe is shared by all players. The first Alchemist in the world to brew a new tower gets their name recorded in the Global Codex for good, and everyone sees the discovery as it happens. You can browse unlocked recipes in the Codex and load one into your cauldron with a single click.",
      "When your defense feels ready, summon the Arch-Chimera boss for big rewards, then compare your result on the live Alchemist leaderboard.",
    ],
  },
  {
    id: "faq",
    h2: "AlcheCode TD FAQ",
    faq: [
      { q: "Is AlcheCode TD free?", a: "Yes. AlcheCode TD is a free tower defense game that runs in your browser, with no download." },
      { q: "What makes AlcheCode TD different from other tower defense games?", a: "You craft towers by fusing 2–3 elements instead of picking from a fixed list, you control a hero on the battlefield, and the first player to discover each recipe is recorded in a Global Codex shared by everyone." },
      { q: "Can I play AlcheCode TD on my phone?", a: "The game is designed for keyboard and mouse. Desktop and full-screen mode give the best Alchemy Workshop experience." },
      { q: "What is AlcheCode TD made with?", a: "Phaser 3 for the battlefield, with Cloudflare Workers powering the Global Codex and the leaderboard." },
    ],
  },
];

const vi: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "Cách chơi Nhà Giả Kim (AlcheCode TD)",
    body: [
      "Nhà Giả Kim kết hợp thủ thành (tower defense) với điều khiển tướng. Từng đợt quái kéo theo đường đi, và bạn chặn chúng theo hai cách cùng lúc: pha chế tháp trong Lò Giả Kim rồi đặt lên bản đồ, và tự mình ra trận trong vai Nhà Giả Kim.",
      "Nhận kinh nghiệm trong trận để lên cấp, rồi chọn 1 trong 3 đột biến kỹ năng (perk) để định hình lối chơi cho phần còn lại của trận.",
    ],
    table: {
      head: ["Thao tác", "Phím"],
      rows: [
        ["Di chuyển Nhà Giả Kim", "WASD"],
        ["Tốc biến", "Space"],
        ["Quá Tải (chiêu nổ diện rộng)", "E"],
        ["Pha chế và đặt tháp", "Chuột, ở bảng Lò Giả Kim"],
      ],
    },
  },
  {
    id: "alchemy",
    h2: "Giả kim: hợp nhất 2–3 nguyên tố thành tháp đột biến",
    body: [
      "Thay vì mua tháp theo danh sách cố định, bạn kết hợp 2 hoặc 3 nguyên tố gốc trong lò. Mỗi công thức cho ra một tháp đột biến khác nhau, từ tháp Sốc Nhiệt tới các công trình huyền bí cấp Mythic, và thử nghiệm chính là một nửa niềm vui.",
      "Quái bị hạ rơi ra Tinh Chất nguyên tố. Có tinh chất thì lần pha chế tiếp theo với nguyên tố đó được miễn phí (giảm 100%), nên hãy gom đủ trước khi thử một công thức đắt.",
    ],
  },
  {
    id: "global-codex",
    h2: "Sách Đồ Giám Toàn Cầu: người đầu tiên tìm ra công thức",
    body: [
      "Mọi công thức đều dùng chung cho tất cả người chơi. Nhà Giả Kim đầu tiên trên thế giới pha chế ra một tháp mới sẽ được ghi tên vĩnh viễn vào Sách Đồ Giám Toàn Cầu, và mọi người đều thấy thông báo khám phá ngay lúc đó. Bạn có thể xem các công thức đã mở trong Sách và nạp vào lò chỉ với một cú nhấp.",
      "Khi tuyến phòng thủ đã sẵn sàng, hãy triệu hồi Boss Arch-Chimera để nhận thưởng lớn, rồi so kết quả trên Bảng Xếp Hạng Nhà Giả Kim trực tuyến.",
    ],
  },
  {
    id: "faq",
    h2: "Câu hỏi thường gặp về Nhà Giả Kim",
    faq: [
      { q: "Nhà Giả Kim có miễn phí không?", a: "Có. Nhà Giả Kim (AlcheCode TD) là game thủ thành miễn phí chạy trên trình duyệt, không cần tải." },
      { q: "Nhà Giả Kim khác gì các game thủ thành khác?", a: "Bạn tự chế tháp bằng cách hợp nhất 2–3 nguyên tố thay vì chọn từ danh sách có sẵn, bạn điều khiển tướng trên chiến trường, và người đầu tiên tìm ra mỗi công thức được ghi tên vào Sách Đồ Giám Toàn Cầu dùng chung cho mọi người." },
      { q: "Chơi Nhà Giả Kim trên điện thoại được không?", a: "Game được thiết kế cho bàn phím và chuột. Chơi trên máy tính ở chế độ toàn màn hình sẽ thấy đầy đủ giao diện Lò Giả Kim." },
      { q: "Nhà Giả Kim được làm bằng gì?", a: "Phaser 3 cho chiến trường, Cloudflare Workers cho Sách Đồ Giám Toàn Cầu và bảng xếp hạng." },
    ],
  },
];

export const alchecodeGuide = { en, vi };
