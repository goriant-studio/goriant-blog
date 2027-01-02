// Kiến Ơi! guide on /{lang}/games/kien-oi/.
// Facts come from the source in goriant-tasty-twin/kien-oi (src/config/balance.ts). Update when the game changes.
import type { GuideSection } from "../games.ts";

const en: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "How to play Kiến Ơi!",
    body: [
      "You look after the Blue Nest. Ants follow scent: drag a line from your nest and they walk along it. End the line at food and the workers carry it home. Take it around behind an enemy nest and your fighters march there.",
      "To win, break the gate of every rival nest and beat its queen. If your own queen falls, the match is over and you can start again right away.",
    ],
    list: [
      "Drag with a mouse or a finger to draw a scent trail. Scent runs out, then refills by itself.",
      "Spend food on workers (10), soldiers (25) and acid spitters (40).",
      "Gather and Attack send ants along a ready-made path if you would rather not draw one.",
      "Press Retreat to call everyone home when your nest is in trouble.",
    ],
  },
  {
    id: "tips",
    h2: "Tips for your first win",
    list: [
      "Hatch a few workers first. An army needs food to keep growing.",
      "Trails glow on the ground, and so do the enemy's. A red or yellow line heading your way means visitors.",
      "Don't send every ant. Use 25% or 50% and keep some fighters at home.",
      "Put soldiers in front and spitters behind: spitters shoot from far away but don't last long up close.",
      "With two rival nests, they fight each other too. Sometimes waiting is the clever move.",
    ],
  },
  {
    id: "faq",
    h2: "Kiến Ơi! questions and answers",
    faq: [
      { q: "Is Kiến Ơi! free?", a: "Yes. It runs in your browser with nothing to install. There is nothing to buy inside the game." },
      { q: "What age is it for?", a: "It is designed with children aged 8 to 13 in mind. There is cartoon ant fighting, without blood." },
      { q: "Is there an English version?", a: "Yes, English and Vietnamese. The name means “Hey, ants!” in Vietnamese." },
      { q: "Can I play on a phone?", a: "Yes, by dragging with a finger. Use the full-screen button; turning the phone sideways shows more of the field." },
    ],
  },
];

const vi: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "Cách chơi Kiến Ơi!",
    body: [
      "Bạn chăm Tổ Xanh. Kiến đi theo mùi: kéo một đường từ tổ, cả đàn sẽ bò theo đường đó. Kéo tới chỗ có thức ăn thì kiến thợ tha về. Kéo vòng ra sau tổ địch thì quân lính hành quân tới đó.",
      "Muốn thắng, hãy phá cổng rồi hạ kiến chúa của mọi tổ đối thủ. Kiến chúa của bạn gục thì hết ván, và bạn chơi lại được ngay.",
    ],
    list: [
      "Kéo chuột hoặc ngón tay để vẽ đường mùi. Mùi dùng sẽ hết, rồi tự đầy lại.",
      "Dùng thức ăn để ấp kiến thợ (10), kiến lính (25) và kiến axit (40).",
      "Không muốn vẽ thì bấm Thu thập hoặc Tấn công, kiến đi theo đường có sẵn.",
      "Tổ gặp nguy thì bấm Rút lui để gọi cả đàn về.",
    ],
  },
  {
    id: "tips",
    h2: "Mẹo để thắng ván đầu tiên",
    list: [
      "Ấp thêm vài kiến thợ trước. Muốn có quân đông thì phải có thức ăn.",
      "Đường mùi sáng trên mặt đất, đường của địch cũng vậy. Thấy vệt đỏ hay vàng chỉ về tổ mình là sắp có khách.",
      "Đừng gửi đi hết. Chọn 25% hoặc 50% và chừa vài con giữ nhà.",
      "Cho kiến lính đi trước, kiến axit đứng sau: kiến axit bắn xa nhưng bị áp sát thì yếu.",
      "Đấu hai tổ thì hai tổ đó cũng đánh lẫn nhau. Có lúc đứng chờ mới là khôn.",
    ],
  },
  {
    id: "faq",
    h2: "Hỏi đáp về Kiến Ơi!",
    faq: [
      { q: "Kiến Ơi! có miễn phí không?", a: "Có. Game chạy ngay trên trình duyệt, không cần cài. Trong game không bán gì cả." },
      { q: "Game dành cho bé mấy tuổi?", a: "Game được thiết kế cho trẻ 8 đến 13 tuổi. Có cảnh kiến đánh nhau kiểu hoạt hình, không có máu me." },
      { q: "Có bản tiếng Anh không?", a: "Có, game có tiếng Việt và tiếng Anh." },
      { q: "Chơi trên điện thoại được không?", a: "Được, kéo bằng ngón tay. Hãy bấm chơi toàn màn hình; xoay ngang máy sẽ thấy sân rộng hơn." },
    ],
  },
];

export const kienOiGuide = { en, vi };
