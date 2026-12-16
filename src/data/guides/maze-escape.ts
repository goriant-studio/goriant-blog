// Maze Escape guide on /{lang}/games/maze-escape/ (web-seo-task.md W1.2).
// Facts come from the Maze Escape devlogs #1–#8 (Godot 4.5, top-down, enemies on patrol, treasure = win,
// TileMap levels, Fog of War on Level 4, Difficult mode, player lives + HUD). Update when the game changes.
// Keywords: "maze escape game online", "maze game browser", "maze game with fog of war", "game mê cung online".
import type { GuideSection } from "../games.ts";

const en: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "How to play Maze Escape",
    body: [
      "Maze Escape is a top-down maze game. Each level drops you at the entrance of a maze with one goal: reach the treasure and get out. Enemies patrol the corridors, and touching one costs you a life, so read their patrol routes, wait for a gap and slip past.",
      "Your lives are shown on the HUD at the top of the screen. Lose them all and the level restarts from the beginning.",
    ],
    list: [
      "Move through the maze with the keyboard. Walls are solid: there are no shortcuts through them.",
      "Watch enemies for a moment before you move. Each one walks a fixed route, back and forth.",
      "Find the treasure to clear the level and unlock the next maze.",
      "Desktop is recommended. The Godot web build can be unstable in mobile browsers.",
    ],
  },
  {
    id: "levels",
    h2: "Levels, Fog of War and Difficult mode",
    body: [
      "Every level changes the layout and the pacing. The early mazes teach you to time your moves around patrolling enemies. Later levels add Fog of War: the maze is hidden in darkness and only the area around you is revealed as you explore, so you have to remember the paths you have already seen.",
      "Once you know the mazes, switch to Difficult mode for faster, more punishing runs with fewer mistakes allowed.",
    ],
  },
  {
    id: "behind-the-game",
    h2: "A maze game built from scratch in Godot 4",
    body: [
      "Maze Escape is the first game made on Goriant: a small Godot 4 project, written in GDScript and exported to HTML5 so it runs in your browser with no download. Every step is documented in the devlog, from the first prototype to data-driven enemies, TileMap levels, the Fog of War system and an event-driven game flow.",
      "If you are learning Godot, the tutorials on this site turn those lessons into step-by-step guides: Fog of War with TileMapLayer and an event-driven game flow with Autoloads.",
    ],
  },
  {
    id: "faq",
    h2: "Maze Escape FAQ",
    faq: [
      { q: "Is Maze Escape free?", a: "Yes. Maze Escape is free to play in your browser, with no download and no account." },
      { q: "Can I play Maze Escape on mobile?", a: "The game is made for desktop and keyboard. Some mobile browsers can run the Godot web build, but it may be unstable." },
      { q: "What engine is Maze Escape made with?", a: "Godot 4.5 with GDScript, exported as an HTML5 / WebAssembly build." },
      { q: "Is Maze Escape finished?", a: "It is a playable prototype that keeps growing. New levels and polish are posted in the Maze Escape devlog." },
    ],
  },
];

const vi: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "Cách chơi Maze Escape",
    body: [
      "Maze Escape là game mê cung góc nhìn từ trên xuống. Mỗi màn đưa bạn tới cửa một mê cung với một mục tiêu: tìm kho báu và thoát ra. Kẻ địch tuần tra trong các hành lang, chạm vào là mất một mạng, nên hãy quan sát đường đi của chúng, chờ khoảng trống rồi lách qua.",
      "Số mạng hiển thị trên HUD ở đầu màn hình. Hết mạng thì màn chơi bắt đầu lại từ đầu.",
    ],
    list: [
      "Di chuyển trong mê cung bằng bàn phím. Tường là tường thật: không có đường tắt xuyên tường.",
      "Quan sát kẻ địch một chút trước khi đi. Mỗi con đi đi lại lại trên một lộ trình cố định.",
      "Tìm được kho báu là qua màn và mở khoá mê cung tiếp theo.",
      "Nên chơi trên máy tính. Bản web xuất từ Godot có thể chạy không ổn định trên trình duyệt điện thoại.",
    ],
  },
  {
    id: "levels",
    h2: "Các màn chơi, Fog of War và chế độ Khó",
    body: [
      "Mỗi màn thay đổi bố cục và nhịp độ. Những mê cung đầu dạy bạn canh thời điểm để vượt qua kẻ địch đang tuần tra. Các màn sau có Fog of War (sương mù chiến tranh): mê cung chìm trong bóng tối, chỉ vùng quanh bạn được hé lộ khi khám phá, nên bạn phải nhớ những lối đã đi qua.",
      "Khi đã thuộc đường, hãy chuyển sang chế độ Khó (Difficult) để chơi nhanh hơn, khắt khe hơn và ít cơ hội sửa sai hơn.",
    ],
  },
  {
    id: "behind-the-game",
    h2: "Game mê cung tự làm từ đầu bằng Godot 4",
    body: [
      "Maze Escape là game đầu tiên được làm trên Goriant: một dự án Godot 4 nhỏ, viết bằng GDScript và xuất ra HTML5 để chạy ngay trên trình duyệt, không cần tải. Mọi bước đều được ghi lại trong devlog, từ bản prototype đầu tiên tới kẻ địch theo dữ liệu, màn chơi bằng TileMap, hệ thống Fog of War và luồng game theo sự kiện.",
      "Nếu bạn đang học Godot, các bài hướng dẫn trên Goriant biến những bài học đó thành hướng dẫn từng bước: Fog of War với TileMapLayer và game flow theo sự kiện với Autoload.",
    ],
  },
  {
    id: "faq",
    h2: "Câu hỏi thường gặp về Maze Escape",
    faq: [
      { q: "Maze Escape có miễn phí không?", a: "Có. Maze Escape chơi miễn phí trên trình duyệt, không cần tải, không cần tài khoản." },
      { q: "Chơi Maze Escape trên điện thoại được không?", a: "Game được làm cho máy tính và bàn phím. Một số trình duyệt điện thoại chạy được bản web của Godot nhưng có thể không ổn định." },
      { q: "Maze Escape làm bằng engine gì?", a: "Godot 4.5 với GDScript, xuất ra bản HTML5 / WebAssembly." },
      { q: "Maze Escape đã hoàn thành chưa?", a: "Đây là bản prototype chơi được và vẫn đang được làm tiếp. Màn mới và các bản cải tiến được đăng trong devlog Maze Escape." },
    ],
  },
];

export const mazeEscapeGuide = { en, vi };
