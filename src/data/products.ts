/**
 * Paid templates / source code for other developers (T4.2, see MONETIZATION_TASKS.md).
 *
 * A product is OFF until at least one store URL is filled in: no box under its tutorial, no card on
 * /templates, no footer link. Build the zip with `node scripts/build-template.mjs <id>`
 * (→ dist-templates/<id>.zip), upload it to Gumroad and/or itch.io, then paste the URLs here and rebuild.
 */
import type { L } from "./games";

export interface Product {
  id: string;
  name: L;
  pitch: L;
  /** What the buyer gets, shown as a list. */
  includes: { en: string[]; vi: string[] };
  /** Stack shown as small pills. */
  stack: string[];
  /** Shown on the button, e.g. "$9". Leave empty to let the store page show the price. */
  price: string;
  /** Store pages. Empty = product hidden. */
  urls: { gumroad?: string; itch?: string };
  /** Slug of the tutorial post that teaches it (same slug in blog-en and blog-vi). */
  tutorial?: string;
  /** Folder under templates/ that build-template.mjs zips. */
  source?: string;
}

export const products: Product[] = [
  {
    id: "snake3d-starter",
    name: { en: "Snake 3D Starter (Three.js)", vi: "Snake 3D Starter (Three.js)" },
    pitch: {
      en: "The Snake 3D game from this blog as a clean, commented starter: grid logic, smooth movement, a following camera, touch controls. No build step.",
      vi: "Game Snake 3D trên blog này dưới dạng starter gọn, có chú thích: logic lưới, di chuyển mượt, camera bám theo, điều khiển cảm ứng. Không cần build.",
    },
    includes: {
      en: [
        "Full source: index.html + 3 small ES modules (config, game, input)",
        "Fixed-tick logic with frame-rate independent smoothing",
        "Mesh pooling (no allocations while playing), light/dark theme",
        "Keyboard, swipe and on-screen D-pad",
        "README with 6 ideas to turn it into your own game",
      ],
      vi: [
        "Toàn bộ mã nguồn: index.html + 3 module ES nhỏ (config, game, input)",
        "Logic theo nhịp cố định, làm mượt không phụ thuộc FPS",
        "Tái sử dụng mesh (không cấp phát khi đang chơi), giao diện sáng/tối",
        "Bàn phím, vuốt và D-pad trên màn hình",
        "README với 6 gợi ý để biến nó thành game của riêng bạn",
      ],
    },
    stack: ["Three.js", "JavaScript", "No build"],
    price: "",
    urls: { gumroad: "", itch: "" },
    tutorial: "tutorial-snake-3d-threejs",
    source: "snake3d-starter",
  },
  {
    id: "coop-relay-starter",
    name: { en: "Browser Co-op Starter (binary WebSocket)", vi: "Browser Co-op Starter (WebSocket nhị phân)" },
    pitch: {
      en: "The netcode pattern behind Neon Survivor's co-op, cut down to a runnable starter: rooms, 10-byte binary packets, delta sending, host migration.",
      vi: "Kiến trúc mạng đứng sau chế độ co-op của Neon Survivor, rút gọn thành starter chạy được ngay: phòng, gói nhị phân 10 byte, gửi delta, chuyển host.",
    },
    includes: {
      en: [
        "Node relay server (one dependency: ws) with rooms, room-full check, heartbeat and host migration",
        "Shared binary codec used by client and server",
        "Client NetworkManager with delta sending, ping and bytes/s stats",
        "A small canvas demo: open two tabs and move together",
        "README: protocol table, how to add a packet, deploy behind nginx",
      ],
      vi: [
        "Server relay Node (chỉ một thư viện: ws) có phòng, giới hạn người, heartbeat và chuyển host",
        "Bộ mã hóa nhị phân dùng chung cho client và server",
        "NetworkManager phía client: gửi delta, đo ping, thống kê bytes/giây",
        "Demo canvas nhỏ: mở hai tab và di chuyển cùng nhau",
        "README: bảng giao thức, cách thêm gói tin, deploy sau nginx",
      ],
    },
    stack: ["Node.js", "WebSocket", "JavaScript"],
    price: "",
    urls: { gumroad: "", itch: "" },
    tutorial: "tutorial-browser-coop-binary-websocket",
    source: "coop-relay-starter",
  },
  {
    // Needs the Godot project source (not in this repo). Hidden until it has a `source` folder and a store URL.
    id: "godot-maze-kit",
    name: { en: "Godot Maze Kit (fog of war + game flow)", vi: "Godot Maze Kit (fog of war + game flow)" },
    pitch: {
      en: "Maze Escape's Godot 4 systems: fog of war on a TileMapLayer, an event-driven game flow autoload and level setup.",
      vi: "Các hệ thống Godot 4 của Maze Escape: fog of war trên TileMapLayer, autoload điều khiển game flow theo sự kiện và cách dựng level.",
    },
    includes: { en: [], vi: [] },
    stack: ["Godot 4", "GDScript"],
    price: "",
    urls: {},
    tutorial: "tutorial-godot-fog-of-war-tilemaplayer",
  },
];

export const productLive = (p: Product) => !!(p.urls.gumroad || p.urls.itch);
export const liveProducts = () => products.filter(productLive);
export const productById = (id: string | undefined) => products.find((p) => p.id === id);
