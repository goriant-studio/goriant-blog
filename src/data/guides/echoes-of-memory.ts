// Echoes of Memory guide on /{lang}/games/echoes-of-memory/ (web-seo-task.md W1.2).
// Facts come from src/data/games.ts (story-driven RPG, turn-based combat, exploration, memory fragments, dreamlike world).
import type { GuideSection } from "../games.ts";

const en: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "How to play Echoes of Memory",
    body: [
      "Echoes of Memory is a story-driven browser RPG about piecing together a forgotten past. You wake in a quiet, dreamlike world shaped by what the hero still remembers — and what has faded away.",
      "Explore each region, speak with the people you once knew, navigate turn-based RPG encounters, and collect glowing memory fragments to uncover your story one piece at a time.",
    ],
    list: [
      "Wander a dreamlike world and talk to characters tied to your forgotten past.",
      "Collect scattered memory fragments to unlock new chapters of the story.",
      "Engage in classic turn-based RPG combat during your journey.",
    ],
  },
  {
    id: "exploration-tips",
    h2: "Tips for uncovering every memory",
    list: [
      "Talk to characters more than once as you recover memory fragments — conversations reveal how everything connects.",
      "Search side paths and quiet corners of each map before moving on so you do not miss hidden fragments.",
      "Pace your turns carefully in combat to stay ready for deeper areas of the dream world.",
    ],
  },
  {
    id: "faq",
    h2: "Echoes of Memory FAQ",
    faq: [
      { q: "Is Echoes of Memory free?", a: "Yes. Echoes of Memory runs free in your browser with no download or sign-up." },
      { q: "What kind of combat does Echoes of Memory have?", a: "It features turn-based RPG combat paired with story exploration and dialogue." },
      { q: "Can I play Echoes of Memory without installing anything?", a: "Yes. It is an HTML5 web RPG that launches directly in modern browsers." },
    ],
  },
];

const vi: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "Cách chơi Echoes of Memory",
    body: [
      "Echoes of Memory là game nhập vai cốt truyện (story-driven RPG) chơi trực tiếp trên trình duyệt, kể về hành trình ghép lại quá khứ đã phai nhòa. Bạn thức dậy giữa một thế giới như mơ, nơi cảnh vật được định hình bởi những gì nhân vật còn nhớ.",
      "Hãy khám phá từng vùng đất, trò chuyện với những người bạn từng quen biết, vượt qua các trận đánh theo lượt (turn-based combat) và thu thập từng mảnh ký ức để mở dần câu chuyện.",
    ],
    list: [
      "Lang thang trong thế giới mộng mị và trò chuyện với các nhân vật gắn liền với quá khứ.",
      "Thu thập các mảnh ký ức rải rác để hé lộ từng chương cốt truyện.",
      "Tham gia các trận chiến nhập vai đánh theo lượt cổ điển trên đường phiêu lưu.",
    ],
  },
  {
    id: "exploration-tips",
    h2: "Mẹo khám phá trọn vẹn câu chuyện",
    list: [
      "Quay lại trò chuyện với các nhân vật sau khi tìm được mảnh ký ức mới để hiểu rõ mối liên kết giữa họ.",
      "Khám phá kỹ các lối rẽ phụ trên bản đồ trước khi qua khu vực mới để không bỏ sót mảnh ký ức.",
      "Tính toán từng lượt đánh hợp lý trong giao tranh để giữ sức đi sâu hơn vào thế giới ký ức.",
    ],
  },
  {
    id: "faq",
    h2: "Câu hỏi thường gặp về Echoes of Memory",
    faq: [
      { q: "Echoes of Memory có miễn phí không?", a: "Có. Echoes of Memory chơi miễn phí ngay trên trình duyệt, không cần tải hay đăng ký." },
      { q: "Hệ thống chiến đấu của game như thế nào?", a: "Game sử dụng lối đánh nhập vai theo lượt (turn-based RPG) kết hợp khám phá và hội thoại cốt truyện." },
      { q: "Có cần cài đặt phần mềm để chơi không?", a: "Không cần. Đây là game nhập vai nền web chạy thẳng trên các trình duyệt hiện đại." },
    ],
  },
];

export const echoesGuide = { en, vi };
