---
title: "Hướng dẫn: Làm game Rắn 3D bằng Three.js (di chuyển mượt trên lưới)"
seoTitle: "Làm game Rắn 3D bằng Three.js: hướng dẫn từng bước"
description: "Làm game Snake 3D bằng Three.js không cần build: logic lưới theo nhịp cố định, làm mượt không phụ thuộc FPS, tái sử dụng mesh, đệm phím bấm và camera bám theo."
date: 2026-12-10
game: "Snake3D"
tags: ["tutorial", "threejs", "javascript", "snake", "web-game"]
product: "snake3d-starter"
---

[Snake 3D](/vi/games/snake-3d/) là game nhỏ nhất trên Goriant, nhưng lại là game mình bị hỏi "làm sao vậy?" nhiều nhất. Không phải vì nó phức tạp, mà vì nó **trông** rất mượt trong khi luật chơi vẫn nằm gọn trên một lưới ô vuông.

Bài này dựng lại game từ đầu bằng JavaScript thuần và [Three.js](https://threejs.org/). Không bundler, không npm: một file HTML và vài module ES. Cuối bài bạn sẽ có:

- con rắn sống trên các ô lưới số nguyên (va chạm chính xác tuyệt đối),
- mesh trượt mượt giữa các ô ở mọi FPS,
- không cấp phát bộ nhớ nào khi đang chơi,
- phím bấm không bao giờ bị "nuốt" khi rẽ hai lần thật nhanh,
- camera bám theo đầu rắn mà không làm bạn chóng mặt.

---

## 1. Ý tưởng cốt lõi: hai đồng hồ

Game theo lưới có hai việc cần nhịp thời gian khác nhau:

| Việc | Khi nào | Làm việc với |
|---|---|---|
| **Logic**: di chuyển, ăn, va chạm | Mỗi `TICK_MS` (150 ms) | Số nguyên: ô `(x, z)` |
| **Vẽ**: mesh nằm ở đâu trên màn hình | Mỗi khung hình (60–144 fps) | Số thực: vị trí trong thế giới |

Hầu hết lỗi "rắn của mình bị giật" đến từ việc trộn hai thứ này: hoặc rắn nhảy cả ô mỗi tick (giật), hoặc logic dùng số thực (va chạm lờ mờ, rắn cắt góc).

Hãy tách chúng ra. Logic chỉ ghi một vị trí **đích** trong thế giới. Phần vẽ cho mỗi mesh trượt dần về đích của nó.

---

## 2. Chuẩn bị: Three.js từ CDN với import map

```html
<script type="importmap">
  { "imports": { "three": "https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.js" } }
</script>
<canvas id="game"></canvas>
<script type="module" src="src/game.js"></script>
```

Chạy thư mục bằng server tĩnh bất kỳ (`npx serve .`). Mở file trực tiếp từ ổ đĩa sẽ không chạy: trình duyệt chặn module ES trên `file://`.

Renderer, với một thiết lập rất quan trọng trên điện thoại:

```js
import * as THREE from 'three';

const mobile = 'ontouchstart' in window;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile });
// Màn hình 3x phải vẽ gấp 9 lần số pixel mà nhìn gần như không khác: giới hạn lại.
renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 60);
```

Mặt phẳng `far` gần (60) cộng với `scene.fog` vừa giấu mép bàn chơi đẹp mắt, vừa giữ độ chính xác chiều sâu tốt.

---

## 3. Ô lưới → vị trí trong thế giới

Bàn chơi có `GRID × GRID` ô, tâm ở gốc tọa độ. Một hàm nhỏ đổi một ô thành tâm của ô đó trong thế giới:

```js
const GRID = 20;
const HALF = GRID / 2;
const cellToWorld = (gx, gz) => ({ x: gx - HALF + 0.5, z: gz - HALF + 0.5 });
```

Mỗi đốt rắn lưu cả hai:

```js
// đầu rắn đứng đầu mảng
snake = [{ x: 10, z: 10, mesh, tx: 0.5, tz: 0.5 }, /* … */];
// x, z   = ô (logic)
// tx, tz = vị trí đích trong thế giới (vẽ)
```

---

## 4. Một geometry, hai material, một pool mesh

Mọi đốt rắn dùng **chung** một `BoxGeometry`. Đầu và thân dùng chung hai material. Nếu tạo geometry hay material mới cho từng đốt, mỗi lần ăn mồi bạn lại đẩy thêm buffer mới lên GPU.

Đốt rắn cũng không bao giờ bị hủy. Chúng quay về một pool:

```js
const segmentGeo = new THREE.BoxGeometry(0.85, 0.85, 0.85);
const headMat = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.4 });
const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3 });

const pool = [];
function takeMesh() {
  let mesh = pool.pop();
  if (!mesh) {
    mesh = new THREE.Mesh(segmentGeo, bodyMat);
    scene.add(mesh);
  }
  mesh.visible = true;
  return mesh;
}
function releaseMesh(mesh) {
  mesh.visible = false;
  pool.push(mesh);
}
```

Sau vài giây đầu của một lượt chơi, game không cấp phát gì nữa: không có lúc garbage collector dừng game giữa một cú rẽ.

---

## 5. Tick logic: chỉ một mesh di chuyển

Đây là mẹo mình thích nhất. Khi rắn đi một ô, bạn có thể nghĩ mọi đốt đều phải trượt lên một ô. Không cần:

- một mesh **đầu mới** xuất hiện ở vị trí đầu cũ rồi trượt lên một ô;
- **đầu cũ** chỉ đổi sang material của thân;
- mesh **đuôi** quay về pool (trừ khi vừa ăn mồi).

Các đốt thân không bao giờ di chuyển. Mỗi tick chỉ một mesh chuyển động, vậy mà cả con rắn vẫn trông như đang trườn.

```js
function step() {
  if (queue.length) dir = queue.shift();
  const head = snake[0];
  const nx = head.x + dir.x;
  const nz = head.z + dir.z;

  if (nx < 0 || nx >= GRID || nz < 0 || nz >= GRID) return gameOver();
  const ate = nx === food.x && nz === food.z;
  // Đuôi rời ô của nó trong tick này (trừ khi ăn), nên đi vào ô đuôi là hợp lệ.
  const body = ate ? snake : snake.slice(0, -1);
  if (body.some((s) => s.x === nx && s.z === nz)) return gameOver();

  head.mesh.material = bodyMat;
  const mesh = takeMesh();
  mesh.material = headMat;
  mesh.position.copy(head.mesh.position);       // bắt đầu từ chỗ đầu cũ
  const w = cellToWorld(nx, nz);
  snake.unshift({ x: nx, z: nz, mesh, tx: w.x, tz: w.z });

  if (ate) {
    score += 10;
    placeFood();
  } else {
    releaseMesh(snake.pop().mesh);
  }
}
```

Để ý luật về đuôi: đuổi theo đuôi mình là hợp lệ trong Snake cổ điển, vì đuôi rời khỏi ô ngay trong cùng tick đó. Nhiều bản làm lại xử lý sai chỗ này và cho người chơi thua một cách oan uổng.

---

## 6. Vẽ: làm mượt không phụ thuộc FPS

Cách quen thuộc `position += (target - position) * 0.2` chạy **nhanh hơn** trên màn 144 Hz so với màn 60 Hz, vì nó được gọi nhiều lần hơn. Hãy dùng bước thời gian:

```js
const smooth = (speed, dt) => 1 - Math.exp(-speed * dt);

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);   // chặn lại sau khi chuyển tab
  if (state === 'playing' && performance.now() - lastTick >= tickMs) {
    lastTick = performance.now();
    step();
  }

  const k = smooth(14, dt);
  for (const s of snake) {
    s.mesh.position.x += (s.tx - s.mesh.position.x) * k;
    s.mesh.position.z += (s.tz - s.mesh.position.z) * k;
  }
  renderer.render(scene, camera);
});
```

`1 - exp(-speed · dt)` thu hẹp cùng một tỉ lệ khoảng cách mỗi giây, bất kể FPS. Với speed 14, đầu rắn đi được ~90% một ô trong khoảng 160 ms, nhỉnh hơn một tick 150 ms một chút, nên nó không bao giờ khựng lại.

Hai chi tiết rẻ mà ăn tiền: thân nhỏ dần về phía đuôi (`scale = 0.95 - i / length * 0.15`) và đầu "thở" theo hàm sin.

---

## 7. Phím bấm: đệm hai lượt rẽ, so với lượt cuối

Lỗi kinh điển: rắn đang đi sang phải, bạn bấm **lên** rồi **trái** thật nhanh. Cả hai lần bấm rơi vào cùng một tick 150 ms. Nếu chỉ lưu một "hướng tiếp theo", lần bấm thứ hai hoặc ghi đè lần đầu (rẽ trái đâm vào thân: thua), hoặc bị bỏ qua.

Giữ một hàng đợi nhỏ, và kiểm tra quay đầu so với hướng **cuối cùng trong hàng đợi**, không phải hướng hiện tại:

```js
function turn(x, z) {
  const last = queue.at(-1) ?? dir;
  if ((last.x === -x && last.z === -z) || (last.x === x && last.z === z)) return;
  if (queue.length < 2) queue.push({ x, z });
}
```

`step()` lấy một lượt rẽ ra khỏi hàng đợi mỗi tick. Bàn phím, vuốt và D-pad trên màn hình đều chỉ gọi `turn()`.

---

## 8. Mồi luôn nằm ở ô trống

Thử ô ngẫu nhiên cho tới khi gặp ô trống sẽ chậm dần (và có thể lặp mãi) khi rắn phủ gần kín bàn. Thay vào đó hãy lập danh sách ô trống; nếu danh sách rỗng, người chơi đã thắng:

```js
function placeFood() {
  const taken = new Set(snake.map((s) => s.z * GRID + s.x));
  const free = [];
  for (let i = 0; i < GRID * GRID; i++) if (!taken.has(i)) free.push(i);
  if (!free.length) return false;
  const cell = free[Math.floor(Math.random() * free.length)];
  food.x = cell % GRID;
  food.z = Math.floor(cell / GRID);
  return true;
}
```

400 ô chẳng là gì với một tick 150 ms.

---

## 9. Camera bám theo một chút thôi

Camera dính chặt vào đầu rắn làm người chơi say trong game lưới. Camera đứng yên thì nhìn chết cứng. Ở giữa: trôi **một phần nhỏ** về phía đầu rắn, cùng kiểu làm mượt hàm mũ.

```js
camGoal.set(head.x * 0.15, 20, 18 + head.z * 0.1);
lookGoal.set(head.x * 0.2, 0, head.z * 0.2);
const c = smooth(4, dt);
camera.position.lerp(camGoal, c);
look.lerp(lookGoal, c);
camera.lookAt(look);
```

`camGoal`, `lookGoal` và `look` được tạo một lần, bên ngoài vòng lặp. `new THREE.Vector3()` bên trong `setAnimationLoop` là hơn 60 lần cấp phát nhỏ mỗi giây mà chẳng để làm gì.

---

## 10. Đi tiếp từ đây

- **Tăng tốc:** bớt 2 ms khỏi `tickMs` mỗi lần ăn mồi, thấp nhất 70 ms.
- **Tường xuyên qua:** `nx = (nx + GRID) % GRID` thay vì thua.
- **Chướng ngại vật:** một `Set` các ô bị chặn, kiểm tra trong `step()` và bỏ qua trong `placeFood()`.
- **Đưa lên cổng game:** một số cổng game không cho tải từ CDN: tải `three.module.js` về và trỏ import map tới file local.

Bạn có thể [chơi bản thật ở đây](/vi/games/snake-3d/play/) và đọc chuyện game bắt đầu thế nào ở [Devlog #01](/vi/blog/snake3d-devlog-01-the-classic-snake-goes-3d/).

Nếu bạn muốn trọn bộ project một lần (file cấu hình, điều khiển cảm ứng, giao diện sáng/tối, màn tạm dừng và game over, cùng README với thêm nhiều ý tưởng), **Snake 3D Starter** ở ngay bên dưới. Có câu hỏi gì cứ để lại bình luận nhé.

---

📚 Thêm hướng dẫn từng bước từ game thật: **[Hướng dẫn làm game: Godot 4, Three.js và multiplayer](/vi/tutorials/)**
