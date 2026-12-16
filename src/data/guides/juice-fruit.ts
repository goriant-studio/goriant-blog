// Juice Fruit guide on /{lang}/games/juice-fruit/ (web-seo-task.md W1.2).
// Facts come from the build in public/games/JuiceFruite (Phaser 3: fruit and fish card sets, "Level: n",
// "Time: ns" countdown, "LEVEL n COMPLETE!" → "Next Level", "GAME OVER"). Update when the game changes.
// Keywords: "memory matching game online", "card flip memory game", "game lật hình", "game lật thẻ trí nhớ".
import type { GuideSection } from "../games.ts";

const en: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "How to play Juice Fruit",
    body: [
      "Juice Fruit is a card-flip memory game. All the cards start face down. Flip two at a time: if the pictures match, the pair stays open; if not, both cards turn back over and you have to remember where they were.",
      "Each level runs against a timer. Open every pair before the time runs out to clear the level and move on to the next one. If the timer reaches zero first, it's game over.",
    ],
    list: [
      "Click a card to flip it on desktop, or tap it on a phone.",
      "Cards come in two themes: fruits and fishes.",
      "Later levels give you more to remember in the same race against the clock.",
    ],
  },
  {
    id: "tips",
    h2: "Memory tips to clear levels faster",
    list: [
      "Flip the corners and edges first: positions there are easier to remember than cards in the middle.",
      "Say the picture in your head when you see it (\"banana, top left\"). Naming things helps you remember them.",
      "When a new card matches one you have already seen, open the pair right away before you forget it.",
      "Don't click at random when time is short: one remembered pair is worth more than two lucky guesses.",
    ],
  },
  {
    id: "behind-the-game",
    h2: "A simple memory game for all ages",
    body: [
      "Juice Fruit is built with Phaser 3 and runs in any modern browser on desktop, tablet or phone, with no download and no account. It is a quick brain-training game you can play for a minute, and a good first game for kids who are learning to match pictures.",
    ],
  },
  {
    id: "faq",
    h2: "Juice Fruit FAQ",
    faq: [
      { q: "Is Juice Fruit free?", a: "Yes. Juice Fruit is free to play in your browser." },
      { q: "Can kids play Juice Fruit?", a: "Yes. There is no text to read and no violence: just fruit and fish pictures to match." },
      { q: "Does Juice Fruit work on phones?", a: "Yes. Tap the cards to flip them. It also works on tablets and desktop browsers." },
    ],
  },
];

const vi: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "Cách chơi Juice Fruit",
    body: [
      "Juice Fruit là game lật thẻ luyện trí nhớ. Mọi thẻ bắt đầu ở mặt úp. Mỗi lượt lật hai thẻ: nếu hai hình giống nhau thì cặp thẻ được giữ mở; nếu khác thì cả hai úp lại và bạn phải nhớ chúng nằm ở đâu.",
      "Mỗi màn có đồng hồ đếm ngược. Lật hết các cặp trước khi hết giờ để qua màn tiếp theo. Đồng hồ về 0 trước là thua (game over).",
    ],
    list: [
      "Trên máy tính nhấp chuột vào thẻ để lật, trên điện thoại thì chạm vào thẻ.",
      "Thẻ có hai chủ đề: trái cây và cá.",
      "Các màn sau có nhiều thứ phải nhớ hơn trong cùng một cuộc đua với thời gian.",
    ],
  },
  {
    id: "tips",
    h2: "Mẹo ghi nhớ để qua màn nhanh hơn",
    list: [
      "Lật các thẻ ở góc và mép trước: vị trí ở đó dễ nhớ hơn các thẻ ở giữa.",
      "Đọc thầm tên hình khi thấy nó (\"chuối, góc trên trái\"). Gọi tên giúp nhớ lâu hơn.",
      "Thẻ mới lật trùng với một thẻ đã thấy thì mở cặp đó ngay, trước khi quên.",
      "Sắp hết giờ cũng đừng bấm bừa: một cặp nhớ chắc đáng giá hơn hai lần đoán may.",
    ],
  },
  {
    id: "behind-the-game",
    h2: "Game lật hình đơn giản cho mọi lứa tuổi",
    body: [
      "Juice Fruit được làm bằng Phaser 3 và chạy trên mọi trình duyệt hiện đại, trên máy tính, máy tính bảng hay điện thoại, không cần tải, không cần tài khoản. Đây là game luyện trí nhớ nhanh, chơi một phút cũng vui, và là game đầu tiên phù hợp cho bé đang tập ghép hình giống nhau.",
    ],
  },
  {
    id: "faq",
    h2: "Câu hỏi thường gặp về Juice Fruit",
    faq: [
      { q: "Juice Fruit có miễn phí không?", a: "Có. Juice Fruit chơi miễn phí trên trình duyệt." },
      { q: "Trẻ em chơi Juice Fruit được không?", a: "Được. Game không cần đọc chữ, không có bạo lực: chỉ có hình trái cây và cá để ghép cặp." },
      { q: "Juice Fruit chơi trên điện thoại được không?", a: "Được. Chạm vào thẻ để lật. Game cũng chạy trên máy tính bảng và trình duyệt máy tính." },
    ],
  },
];

export const juiceFruitGuide = { en, vi };
