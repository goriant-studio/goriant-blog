// Neon Survivor guide on /{lang}/games/neon-survivor/ (seo-task.md P2).
// Facts come from the game repo (goriant-tasty-twin/neon-survivor): src/config/gameData.js, src/i18n/en.js,
// en.data.js, server/index.js (MAX_PLAYERS_PER_ROOM = 4). Update this file when those change.
// Each H2 carries one target keyword: "how to play neon survivor", "neon survivor co-op", "game giống vampire survivors"…
import type { GuideSection } from "../games.ts";

const en: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "How to play Neon Survivor",
    body: [
      "You pilot a neon drone in an arena that fills up with cyber swarms. Your weapons fire on their own: your job is to move, dodge and pick upgrades. Every time you level up, choose 1 of 3 upgrade cards to add a new weapon, level one up or grab a passive.",
      "New to the game? Open Settings → Training for a short tutorial on moving, dashing and picking cards.",
    ],
    table: {
      head: ["Action", "Desktop", "Phone / tablet"],
      rows: [
        ["Move", "WASD", "Drag the joystick on the left half of the screen"],
        ["Dash", "Space", "💨 button"],
        ["Galaxy Bomb", "T", "🌌 button"],
        ["Pick an upgrade card", "Click, or press 1 / 2 / 3", "Tap the card"],
        ["Crystal Cannon (unlocked from the start)", "Q", "💎 button"],
        ["Skills bought in the shop: Freeze, Shockwave, Radiation, Coffin", "E, R, 5, F (open shop: P)", "🛒 Shop button, then the skill buttons"],
      ],
    },
    list: [
      "On a phone, turn it to landscape for the best controls.",
      "Campaign: 10 levels, each with 3–5 waves and a boss at the end. Credits from each wave buy skills and weapon upgrades in the shop.",
      "Endless mode unlocks at level 5: difficulty keeps rising until you fall.",
      "Daily Challenge: one run a day with its own leaderboard.",
    ],
  },
  {
    id: "co-op",
    h2: "Neon Survivor co-op: play with friends online",
    body: [
      "Neon Survivor is built for online co-op. A room holds up to 4 players, and everyone plays in the same arena in real time, right in the browser: no download, no account needed to join.",
      "The Laser Tether is what makes co-op different: stay close to a teammate and a laser beam links your drones, cutting through every enemy between you. With three pilots the beams close into a Faraday Triangle Cage that deals 1.45× damage inside.",
    ],
    list: [
      "Quick match: join a public room with other players.",
      "Invite: share your room link or room code with a friend; they open it and land in your room.",
      "Rename & room code (Settings): pick your pilot name for the leaderboard and a fixed room code for your group.",
      "Playing alone? Turn on the AI wingman in the menu and it fights next to you, tether included.",
    ],
  },
  {
    id: "drone-classes",
    h2: "Drone classes",
    table: {
      head: ["Class", "Element", "What it does"],
      rows: [
        ["Pyro Striker", "Fire", "Fires plasma that sets enemies on fire. Pair with a teammate's Ice for a Thermal Shock."],
        ["Cryo Phantom", "Ice", "Ice orbs circle you and slow enemies. Pair with Fire or Volt to detonate them."],
        ["Volt Vanguard", "Volt", "Chain lightning jumps between many targets and boosts Laser Tether damage."],
      ],
    },
    body: ["In co-op, a team with all three elements triggers every reaction below."],
  },
  {
    id: "elemental-reactions",
    h2: "Elemental reactions",
    body: [
      "Hit an enemy with two different elements and it reacts: a blast that hurts every enemy around it. Reactions are strongest in co-op, where each teammate brings a different element, and they can chain into a Reaction Chain.",
    ],
    table: {
      head: ["Elements", "Reaction", "Damage"],
      rows: [
        ["Fire + Ice", "Thermal Shock", "2.6×"],
        ["Fire + Volt", "Overload", "2.5×"],
        ["Ice + Volt", "Superconduct", "2.3×"],
      ],
    },
    list: [
      "Solo with only Fire or Ice? The game makes sure a weapon of the opposite element shows up in your upgrade cards, so you can react on your own.",
    ],
  },
  {
    id: "weapon-evolutions",
    h2: "Weapons and evolutions",
    body: [
      "Weapons level up to 5. A max-level weapon plus its paired passive evolves into a much stronger form:",
    ],
    table: {
      head: ["Weapon (level 5)", "+ Passive", "= Evolution"],
      rows: [
        ["Thermal Plasma Gun", "Self-Repairing Nano Armor", "Solar Flare: shots explode into fire zones that heal you"],
        ["Frost Satellites", "Neon Jet Engine", "Absolute Zero: 8 giant ice orbs that fully freeze enemies"],
        ["Tesla Arc", "Chrono Reactor", "Storm Grid: lightning links 10 enemies into a shocking grid"],
      ],
    },
    list: [
      "Other weapons: Photon Boomerang Disc (Fire), Cryo Shockwave (Ice), Laser Tether Amplifier (Volt).",
    ],
  },
  {
    id: "bosses",
    h2: "Bosses",
    list: [
      "Omega Mainframe: the main boss of most levels. Bosses get stronger each level and change attacks between phases.",
      "Doom Pumpkin Boss: a kamikaze. Once armed it explodes after 3 seconds and the blast is an instant KO: run or dash away.",
      "Overmind Core: sweeps a laser across the arena. Move when the cyan reticle locks on you.",
      "Overlord Mainframe: the final boss. Destroy it to beat the campaign.",
      "Holiday event (1 December – 31 January): Chaos Santa, Frostbite Snowman and Rampaging Rudolph appear in the last wave.",
    ],
  },
  {
    id: "like-vampire-survivors",
    h2: "A co-op game like Vampire Survivors, in your browser",
    body: [
      "If you like Vampire Survivors and other survivors-like or bullet heaven games, Neon Survivor plays the same loop: auto-firing weapons, upgrade cards on every level-up, evolutions and huge swarms.",
      "What it adds: real-time online co-op for up to 4 players, the Laser Tether between teammates, elemental reactions that reward mixing classes, an AI wingman for solo runs, and it runs free in any browser, on desktop or phone.",
    ],
  },
  {
    id: "faq",
    h2: "FAQ",
    faq: [
      { q: "Is Neon Survivor free?", a: "Yes. Neon Survivor is free to play in your browser. The planned shop only sells cosmetics that never change your stats." },
      { q: "Do I need to download anything?", a: "No. It runs in any modern browser at neon.goriant.com or from the Play button on this page." },
      { q: "Can I play Neon Survivor on my phone?", a: "Yes. Use the on-screen joystick and buttons, with the phone in landscape." },
      { q: "How do I play Neon Survivor with a friend?", a: "Press Invite in the menu and send the link or room code to your friend, or use Quick match to join a public room. A room holds up to 4 players." },
      { q: "Is there a single-player mode?", a: "Yes. Play solo with the AI wingman turned on, or off for a harder run. Campaign, Endless and the Daily Challenge all work solo." },
      { q: "Is my progress saved?", a: "Your records are saved on your device. Sign in with a goriant.com account to appear on the leaderboard." },
    ],
  },
];

const vi: GuideSection[] = [
  {
    id: "how-to-play",
    h2: "Cách chơi Neon Survivor",
    body: [
      "Bạn điều khiển một drone neon giữa đấu trường đầy bầy quái cyber. Vũ khí tự bắn: việc của bạn là di chuyển, né và chọn nâng cấp. Mỗi lần lên cấp, chọn 1 trong 3 thẻ nâng cấp để thêm vũ khí mới, tăng cấp vũ khí hoặc lấy trang bị bị động.",
      "Mới chơi? Vào Cài đặt → Huấn luyện để học nhanh cách di chuyển, lướt và chọn thẻ.",
    ],
    table: {
      head: ["Thao tác", "Máy tính", "Điện thoại / máy tính bảng"],
      rows: [
        ["Di chuyển", "WASD", "Kéo joystick ở nửa trái màn hình"],
        ["Lướt (Dash)", "Space", "Nút 💨"],
        ["Bom Ngân Hà", "T", "Nút 🌌"],
        ["Chọn thẻ nâng cấp", "Click, hoặc phím 1 / 2 / 3", "Chạm vào thẻ"],
        ["Pháo Pha Lê (có sẵn từ đầu)", "Q", "Nút 💎"],
        ["Kỹ năng mua ở cửa hàng: Đóng băng, Sóng xung kích, Phóng xạ, Quan tài", "E, R, 5, F (mở cửa hàng: P)", "Nút 🛒 Cửa hàng, rồi các nút kỹ năng"],
      ],
    },
    list: [
      "Trên điện thoại, xoay ngang màn hình để điều khiển dễ nhất.",
      "Chiến dịch: 10 màn, mỗi màn 3–5 đợt quái và boss ở cuối. Xu nhận sau mỗi đợt dùng để mua kỹ năng và nâng cấp vũ khí trong cửa hàng.",
      "Chế độ Vô tận mở khi đạt cấp 5: độ khó tăng mãi cho tới khi bạn gục.",
      "Thử thách hằng ngày: mỗi ngày một lượt, có bảng xếp hạng riêng.",
    ],
  },
  {
    id: "co-op",
    h2: "Chơi Neon Survivor co-op với bạn bè",
    body: [
      "Neon Survivor được làm để chơi co-op online. Mỗi phòng tối đa 4 người, cùng chiến đấu trong một đấu trường theo thời gian thực ngay trên trình duyệt: không cần tải, không cần tài khoản để vào phòng.",
      "Điểm khác biệt là tia Laser Tether: đứng gần đồng đội thì tia laser nối hai drone, cắt mọi con quái nằm giữa. Có ba người thì các tia khép thành Lồng Tam Giác Faraday, gây 1,45× sát thương bên trong.",
    ],
    list: [
      "Ghép nhanh (Quick match): vào phòng công khai cùng người chơi khác.",
      "Mời: gửi link phòng hoặc mã phòng cho bạn bè, bạn mở link là vào đúng phòng của bạn.",
      "Đổi tên & mã phòng (Cài đặt): đặt tên phi công cho bảng xếp hạng và mã phòng cố định cho nhóm.",
      "Chơi một mình? Bật AI wingman trong menu, đồng đội AI sẽ chiến đấu cạnh bạn, có cả tia tether.",
    ],
  },
  {
    id: "drone-classes",
    h2: "Các lớp drone",
    table: {
      head: ["Lớp", "Hệ", "Đặc điểm"],
      rows: [
        ["Pyro Striker", "Lửa", "Bắn đạn plasma gây cháy. Kết hợp Băng của đồng đội để tạo Sốc Nhiệt."],
        ["Cryo Phantom", "Băng", "Cầu băng xoay quanh làm chậm quái. Kết hợp Lửa hoặc Điện để kích nổ."],
        ["Volt Vanguard", "Điện", "Hồ quang giật lan nhiều mục tiêu và tăng sát thương tia Laser Tether."],
      ],
    },
    body: ["Khi chơi co-op, đội có đủ ba hệ sẽ kích được mọi phản ứng bên dưới."],
  },
  {
    id: "elemental-reactions",
    h2: "Phản ứng nguyên tố",
    body: [
      "Đánh một con quái bằng hai hệ khác nhau sẽ tạo phản ứng: một vụ nổ gây sát thương cho mọi quái xung quanh. Phản ứng mạnh nhất khi chơi co-op, mỗi người mang một hệ, và có thể nối thành Chuỗi Phản Ứng.",
    ],
    table: {
      head: ["Hai hệ", "Phản ứng", "Sát thương"],
      rows: [
        ["Lửa + Băng", "Sốc Nhiệt (Thermal Shock)", "2,6×"],
        ["Lửa + Điện", "Quá Tải (Overload)", "2,5×"],
        ["Băng + Điện", "Siêu Dẫn (Superconduct)", "2,3×"],
      ],
    },
    list: [
      "Chơi một mình mà chỉ có hệ Lửa hoặc Băng? Game đảm bảo thẻ vũ khí hệ đối lập sẽ xuất hiện khi lên cấp để bạn tự kích phản ứng.",
    ],
  },
  {
    id: "weapon-evolutions",
    h2: "Vũ khí và tiến hoá",
    body: ["Vũ khí lên tối đa cấp 5. Vũ khí cấp 5 cộng với trang bị bị động đi kèm sẽ tiến hoá thành dạng mạnh hơn nhiều:"],
    table: {
      head: ["Vũ khí (cấp 5)", "+ Bị động", "= Tiến hoá"],
      rows: [
        ["Súng Plasma Nhiệt", "Lõi Giáp Nano Tự Phục Hồi", "Solar Flare: đạn nổ thành vùng lửa và hồi máu cho bạn"],
        ["Vệ Tinh Băng Giá", "Động Cơ Phản Lực Neon", "Absolute Zero: 8 cầu băng khổng lồ đóng băng hẳn quái"],
        ["Hồ Quang Tesla", "Lò Phản Ứng Thời Không", "Storm Grid: sét nối 10 con quái thành lưới điện"],
      ],
    },
    list: ["Vũ khí khác: Đĩa Quang Học Boomerang (Lửa), Sóng Xung Kích Hàn Băng (Băng), Khuếch Đại Dây Laser (Điện)."],
  },
  {
    id: "bosses",
    h2: "Boss",
    list: [
      "Omega Mainframe: boss chính của hầu hết các màn. Boss mạnh dần theo màn và đổi đòn đánh qua từng giai đoạn.",
      "Boss Bí Ngô Hủy Diệt: boss cảm tử. Khi đã kích hoạt, nó nổ sau 3 giây và trúng là gục ngay: chạy hoặc lướt ra xa.",
      "Overmind Core: quét tia laser khắp đấu trường. Di chuyển ngay khi tâm ngắm màu xanh khoá vào bạn.",
      "Chúa Tể Overlord Mainframe: boss cuối. Hạ nó để phá đảo chiến dịch.",
      "Sự kiện Giáng Sinh (1/12 – 31/1): Ông Già Noel Hỗn Loạn, Người Tuyết Băng Giá và Tuần Lộc Rudolph Hung Bạo xuất hiện ở đợt cuối.",
    ],
  },
  {
    id: "like-vampire-survivors",
    h2: "Game co-op giống Vampire Survivors, chơi ngay trên web",
    body: [
      "Nếu bạn thích Vampire Survivors và các game survivors-like, bullet heaven, Neon Survivor có cùng vòng lặp: vũ khí tự bắn, chọn thẻ nâng cấp mỗi lần lên cấp, tiến hoá vũ khí và bầy quái đông nghịt.",
      "Điểm thêm: co-op online thời gian thực tối đa 4 người, tia Laser Tether giữa đồng đội, phản ứng nguyên tố thưởng cho việc phối hợp lớp drone, AI wingman khi chơi một mình, và chơi miễn phí trên mọi trình duyệt, cả máy tính lẫn điện thoại.",
    ],
  },
  {
    id: "faq",
    h2: "Câu hỏi thường gặp",
    faq: [
      { q: "Neon Survivor có miễn phí không?", a: "Có. Neon Survivor chơi miễn phí trên trình duyệt. Cửa hàng sắp mở chỉ bán đồ trang trí, không bao giờ tăng chỉ số." },
      { q: "Có cần tải game không?", a: "Không. Game chạy trên mọi trình duyệt hiện đại tại neon.goriant.com hoặc bấm nút Chơi trên trang này." },
      { q: "Chơi Neon Survivor trên điện thoại được không?", a: "Được. Dùng joystick và các nút trên màn hình, xoay ngang điện thoại." },
      { q: "Chơi Neon Survivor với bạn bè thế nào?", a: "Bấm Mời trong menu rồi gửi link hoặc mã phòng cho bạn, hoặc dùng Ghép nhanh để vào phòng công khai. Mỗi phòng tối đa 4 người." },
      { q: "Có chế độ chơi một mình không?", a: "Có. Chơi solo với AI wingman bật, hoặc tắt đi để khó hơn. Chiến dịch, Vô tận và Thử thách hằng ngày đều chơi solo được." },
      { q: "Tiến độ có được lưu không?", a: "Thành tích lưu trên thiết bị của bạn. Đăng nhập tài khoản goriant.com để có tên trên bảng xếp hạng." },
    ],
  },
];

export const neonSurvivorGuide = { en, vi };
