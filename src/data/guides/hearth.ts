// Hearth guide on /{lang}/games/hearth/ (web-seo-task.md W1.2).
// Facts come from src/data/games.ts (hearth: houses, walls, castle, crops, livestock, spearmen, archers, heroes, barracks, raider hordes).
import type { GuideSection } from "../games.ts";

const en: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "How to play Hearth",
    body: [
      "Hearth is a kingdom-building strategy game played directly in your browser. Your realm begins around the central hearth fire: raise houses for your villagers, fortify the perimeter with walls and a castle, and grow your settlement outward.",
      "A strong kingdom runs on food and steel. Cultivate crops and raise livestock to sustain your economy, then spend your resources at the barracks to train spearmen, archers and heroes before raider hordes march against your borders.",
    ],
    list: [
      "Build houses, defensive walls and a castle around the hearth fire.",
      "Plant farm crops and raise livestock to keep your economy growing.",
      "Train spearmen, archers and heroes in the barracks and lead them against raider hordes.",
    ],
  },
  {
    id: "strategy-tips",
    h2: "Early-game kingdom building tips",
    list: [
      "Grow your farms and livestock early so food production never bottlenecks troop training later on.",
      "Combine frontline spearmen with ranged archers behind walls so incoming raiders take damage before reaching melee range.",
      "Keep expanding housing alongside barracks capacity so you can replenish defenders quickly between waves.",
    ],
  },
  {
    id: "faq",
    h2: "Hearth FAQ",
    faq: [
      { q: "Is Hearth free to play?", a: "Yes. Hearth is free to play in your web browser with no download required." },
      { q: "What kind of game is Hearth?", a: "Hearth is a kingdom-building strategy browser game combining village economy, farming, barracks troop training and battles against raider hordes." },
      { q: "Do I need an account to play Hearth?", a: "No account or installation is required — click Play Free Now to start building in your browser." },
    ],
  },
];

const vi: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "Cách chơi Hearth",
    body: [
      "Hearth là game chiến thuật xây dựng vương quốc chơi trực tiếp trên trình duyệt. Vương quốc của bạn khởi đầu quanh ngọn lửa quê hương: dựng nhà cho dân làng, gia cố vòng phòng thủ bằng tường thành cùng lâu đài và từng bước mở rộng lãnh thổ.",
      "Một vương quốc vững mạnh cần cả lương thực lẫn quân đội. Hãy trồng trọt và chăn nuôi để nuôi lớn nền kinh tế, sau đó chiêu mộ lính giáo, cung thủ và anh hùng trong doanh trại để sẵn sàng đánh trả các đợt cướp tấn công biên giới.",
    ],
    list: [
      "Xây dựng nhà cửa, tường thành và lâu đài bảo vệ quanh ngọn lửa trung tâm.",
      "Trồng trọt mùa màng và chăn nuôi gia súc để phát triển kinh tế bền vững.",
      "Huấn luyện lính giáo, cung thủ và anh hùng trong doanh trại để chiến đấu chống lại lũ cướp.",
    ],
  },
  {
    id: "strategy-tips",
    h2: "Mẹo xây dựng và phòng thủ giai đoạn đầu",
    list: [
      "Ưu tiên mở nông trại và chăn nuôi sớm để nguồn lương thực luôn dồi dào khi cần luyện quân liên tục.",
      "Kết hợp lính giáo chắn tuyến đầu với cung thủ đứng sau tường thành để tiêu hao sinh lực lũ cướp từ xa.",
      "Mở rộng nhà dân song song với doanh trại để kịp bổ sung quân số giữa các đợt tấn công.",
    ],
  },
  {
    id: "faq",
    h2: "Câu hỏi thường gặp về Hearth",
    faq: [
      { q: "Hearth có miễn phí không?", a: "Có. Hearth chơi hoàn toàn miễn phí ngay trên trình duyệt web, không cần tải về." },
      { q: "Hearth thuộc thể loại game gì?", a: "Hearth là game chiến thuật xây dựng vương quốc kết hợp phát triển nông trại, huấn luyện quân đội và chiến đấu bảo vệ lãnh thổ." },
      { q: "Có cần đăng ký tài khoản để chơi Hearth không?", a: "Không cần tài khoản hay cài đặt — chỉ cần bấm Chơi miễn phí là vào xây vương quốc ngay." },
    ],
  },
];

export const hearthGuide = { en, vi };
