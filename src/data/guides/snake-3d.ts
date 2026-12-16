// Snake 3D guide on /{lang}/games/snake-3d/ (web-seo-task.md W1.2).
// Facts come from the build in public/games/Snake3D/game.js (GRID = 20, TICK_MS = 150, Arrow/WASD, Space = pause,
// R = restart, swipe + D-pad on touch, best score in localStorage "snake3d_best", ad revive) and devlogs #1–#3.
// Keywords: "snake 3d online", "3d snake game", "play snake in browser", "game rắn 3d".
import type { GuideSection } from "../games.ts";

const en: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "How to play Snake 3D",
    body: [
      "Snake 3D keeps the rules of the classic snake game and moves them onto a glowing 3D board. Your snake slides across a 20 × 20 grid, one cell at a time. Eat the food to grow longer and score points. Hit a wall or your own tail and the run is over.",
      "The camera frames the whole board on every screen, so you can see the food and your tail coming, whether you play on a wide monitor or a phone held upright.",
    ],
    table: {
      head: ["Action", "Desktop", "Phone / tablet"],
      rows: [
        ["Turn", "Arrow keys or WASD", "Swipe, or the on-screen D-pad"],
        ["Pause / resume", "Space", "Tap the screen"],
        ["Restart after game over", "R", "🔄 Restart button"],
        ["Light / dark theme", "🌙 button (top right)", "🌙 button"],
      ],
    },
  },
  {
    id: "tips",
    h2: "Tips for a higher score",
    list: [
      "Play the edges early. While the snake is short, sweep along the walls and keep the middle of the board open for later.",
      "Don't chase every piece of food in a straight line. Think one turn ahead: where will your tail be when you get there?",
      "Inputs are buffered, so two quick key presses become two turns in a row. Use that to U-turn in a tight corridor.",
      "Pause before a tricky turn when you need a breath: the board waits for you.",
      "Your best score is saved in your browser, so you can come back and try to beat it any time.",
    ],
  },
  {
    id: "classic-snake-in-3d",
    h2: "A classic snake game, rebuilt in 3D for the browser",
    body: [
      "Snake 3D is built with Three.js and runs straight in the browser: no download, no account, on PC, Mac, Android or iPhone. The logic stays on a strict grid, so collisions are exact, while the rendering smooths the movement between cells and adds neon lighting, fog and sound.",
      "Curious how it works? The step-by-step Three.js tutorial on this site rebuilds the game from scratch, and the devlogs cover the sound system and the camera that fits the board on any screen.",
    ],
  },
  {
    id: "faq",
    h2: "Snake 3D FAQ",
    faq: [
      { q: "Is Snake 3D free?", a: "Yes. Snake 3D is free to play in your browser. An optional ad lets you continue a run after a game over." },
      { q: "Can I play Snake 3D on my phone?", a: "Yes. Swipe to turn, or use the D-pad that appears on touch screens. The camera adjusts so the whole board fits in portrait or landscape." },
      { q: "Is my high score saved?", a: "Your best score is stored in your browser on this device. Clearing your browser data resets it." },
      { q: "What is Snake 3D made with?", a: "Three.js (WebGL) and plain JavaScript, with no build step. The Snake 3D tutorial on Goriant explains the whole game loop." },
    ],
  },
];

const vi: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "Cách chơi Snake 3D",
    body: [
      "Snake 3D giữ nguyên luật chơi của game rắn săn mồi kinh điển, nhưng đặt lên một bàn chơi 3D phát sáng. Con rắn trượt trên lưới 20 × 20, mỗi lần một ô. Ăn mồi để dài ra và ghi điểm. Đâm vào tường hoặc vào đuôi mình là thua.",
      "Camera luôn canh trọn bàn chơi trên mọi màn hình, nên bạn luôn thấy mồi và đuôi của mình, dù chơi trên màn hình rộng hay điện thoại cầm dọc.",
    ],
    table: {
      head: ["Thao tác", "Máy tính", "Điện thoại / máy tính bảng"],
      rows: [
        ["Đổi hướng", "Phím mũi tên hoặc WASD", "Vuốt, hoặc dùng D-pad trên màn hình"],
        ["Tạm dừng / tiếp tục", "Space", "Chạm vào màn hình"],
        ["Chơi lại khi thua", "R", "Nút 🔄 Restart"],
        ["Giao diện sáng / tối", "Nút 🌙 (góc trên phải)", "Nút 🌙"],
      ],
    },
  },
  {
    id: "tips",
    h2: "Mẹo để đạt điểm cao",
    list: [
      "Đi men theo mép tường khi rắn còn ngắn, chừa khoảng trống ở giữa bàn cho lúc rắn dài.",
      "Đừng lao thẳng tới mồi. Nghĩ trước một nước: lúc tới nơi thì đuôi của bạn đang ở đâu?",
      "Game ghi nhớ phím bấm, bấm nhanh hai phím là rắn rẽ hai lần liên tiếp. Dùng mẹo này để quay đầu trong hành lang hẹp.",
      "Gặp khúc khó thì bấm tạm dừng để thở: bàn chơi sẽ chờ bạn.",
      "Điểm cao nhất được lưu trong trình duyệt, quay lại lúc nào cũng phá kỷ lục được.",
    ],
  },
  {
    id: "classic-snake-in-3d",
    h2: "Game rắn săn mồi kinh điển, làm lại bằng 3D trên trình duyệt",
    body: [
      "Snake 3D được làm bằng Three.js và chạy thẳng trên trình duyệt: không cần tải, không cần tài khoản, chơi được trên PC, Mac, Android hay iPhone. Logic game vẫn chạy trên lưới ô vuông nên va chạm luôn chính xác, còn phần hiển thị làm mượt chuyển động giữa các ô và thêm ánh sáng neon, sương mù và âm thanh.",
      "Muốn biết game được làm thế nào? Bài hướng dẫn Three.js trên Goriant dựng lại game từ đầu, còn các bài devlog kể chuyện làm âm thanh và camera tự canh khung bàn chơi.",
    ],
  },
  {
    id: "faq",
    h2: "Câu hỏi thường gặp về Snake 3D",
    faq: [
      { q: "Snake 3D có miễn phí không?", a: "Có. Snake 3D chơi miễn phí trên trình duyệt. Khi thua, bạn có thể xem một quảng cáo (không bắt buộc) để chơi tiếp lượt đó." },
      { q: "Chơi Snake 3D trên điện thoại được không?", a: "Được. Vuốt để đổi hướng, hoặc dùng D-pad hiện ra trên màn hình cảm ứng. Camera tự chỉnh để cả bàn chơi nằm gọn khi cầm dọc hay ngang." },
      { q: "Điểm cao có được lưu không?", a: "Điểm cao nhất được lưu trong trình duyệt trên thiết bị này. Xoá dữ liệu trình duyệt thì điểm sẽ mất." },
      { q: "Snake 3D được làm bằng gì?", a: "Three.js (WebGL) và JavaScript thuần, không cần bước build. Bài hướng dẫn Snake 3D trên Goriant giải thích toàn bộ vòng lặp game." },
    ],
  },
];

export const snake3dGuide = { en, vi };
