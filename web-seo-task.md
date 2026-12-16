# goriant.com — SEO toàn site

Nguồn: review code `goriant-blog/` + crawl 100 URL trong `sitemap-0.xml` trên bản live, ngày 2026-12-16.
Phạm vi: **cả site** (home, hub game, các trang game, blog, kỹ thuật). SEO riêng cho Neon Survivor nằm ở
`seo-task.md` (gần xong), file này không lặp lại.

---

## Hiện trạng

### Đã tốt (giữ nguyên)

- Canonical, hreflang EN/VI + `x-default`, `trailingSlash: 'always'`, sitemap có `lastmod`, bỏ trang mỏng khỏi sitemap.
- `noindex, follow` cho tag, `/play/`, `/u/`, `/neon/`; `robots.txt` chặn `/admin`, `/go/`.
- JSON-LD: `BlogPosting` + `BreadcrumbList` cho bài blog, `VideoGame` cho trang game, `Organization` + `WebSite` ở home.
- OG image tự sinh cho bài không có cover (`/og/[lang]/[slug].png`), RSS + JSON Feed, Pagefind.
- Title bài blog đa số 45–65 ký tự, description 120–160 ký tự, mỗi trang đúng 1 H1. Cloudflare trước GitHub Pages.

### Vấn đề tìm thấy (đã kiểm tra trên bản live)

| # | Vấn đề | Ở đâu | Mức |
|---|---|---|---|
| 1 | `https://www.goriant.com/` → 301 về **`http://`**goriant.com (hạ HTTPS + 2 bước redirect). `https://goriant.com/en` (thiếu `/`) cũng 301 về `http://…/en/` | Cloudflare / GitHub Pages | Cao |
| 2 | Trang 404 là **"Page not found · GitHub Pages"** mặc định: không menu, không link về site, người vào nhầm thoát luôn | thiếu `src/pages/404.astro` | Cao |
| 3 | Home VI dùng **title tiếng Anh** `Goriant — Indie Games Built in Public` (trùng hệt EN) | `BaseLayout.astro` `DEFAULT_TITLE`, `vi/index.astro` | Cao |
| 4 | H1 home = "Hello everyone! 👋 I'm an indie developer sharing my entire development journey": không có từ khoá nào ("free browser games", "Godot", "web games") | `en/index.astro`, `vi/index.astro` | Cao |
| 5 | Hub game `/en/games/` title chỉ là `Games \| Goriant` (15 ký tự), chỉ 348 chữ nội dung, không có schema `ItemList`. Đây là trang có tiềm năng traffic lớn nhất sau Neon | `en/games/index.astro`, `GamesPortal.astro` | Cao |
| 6 | Trang game (trừ Neon) rất mỏng: **67–110 chữ** (Snake 3D 81, Maze Escape 79, Juice Fruit 77, Your City 67). Title = tên game trơn (`Snake3D \| Goriant`) | `games.ts` → `GameDetailPage.astro` | Cao |
| 7 | Tên game không thống nhất: `Snake3D` / `Snake 3D`, `MazeEscape` / `Maze Escape` → loãng thực thể giống bài học "Neon Protocol" | `games.ts`, title bài blog | Trung bình |
| 8 | Ảnh hero bài blog render `<img alt="">` (vd `tutorial-snake-3d-threejs`) | `DevlogLayout.astro` / `[slug].astro` | Trung bình |
| 9 | Ảnh card game là **SVG** (`hearth.svg`, `neon-survivor.svg`…): không lên Google Images, không dùng được làm og:image | `public/images/*.svg`, `games.ts` | Trung bình |
| 10 | GIF 2,2 MB (`neon-survivor-gameplay.gif`) dù đã có bản `.webp` cùng thư mục; `snake-3d-gameplay.gif` tương tự | `GameDetailPage.astro` | Trung bình |
| 11 | Google Fonts Poppins chặn render (CSS ngoài) trong khi đã cài `@fontsource/be-vietnam-pro`; `goriant-cloud.js` được nhúng **4 lần** trên home | `BaseLayout.astro`, các component community | Trung bình |
| 12 | Không có trang **About / tác giả**; `author` của mọi bài là `Organization` → yếu E-E-A-T cho tutorial | thiếu trang, `[slug].astro` | Trung bình |
| 13 | Tag bị noindex (đúng), nhưng vì thế site **không có trang chủ đề nào** được index cho "Godot tutorial", "Three.js game"… | `blog/tags/[tag].astro` | Trung bình |
| 14 | 2 privacy policy của app khác (`J IDE Lite`, `Snake 3D` Android) nằm trong blog và sitemap, title/description ngắn (49–54 ký tự), lẫn vào luồng devlog | `content/blog-en/*privacy-policy.md` | Thấp |
| 15 | Title bài cũ có emoji đầu + sai ngữ pháp + thiếu tên game: `🧩 Devlog #05 – When My Game Finally Work Again`, `Devlog #01 – The First Maze Prototype`, `Devlog #03 – Keep moving, keep momentum` | `maze-escape-devlog-01/03/05` EN | Thấp |
| 16 | Description ngắn ở trang devlog của game (40–46 ký tự: `Devlog – Snake3D`, `Devlog – Juice Fruit`…) | `GameDevlogPage.astro`, `games.ts` `devlog.intro` | Thấp |
| 17 | `Organization.sameAs` chỉ có Facebook + YouTube, thiếu itch.io, CrazyGames, GitHub | `BaseLayout.astro`, `index.astro` | Thấp |
| 18 | Hai đoạn khai báo GA4 + Organization JSON-LD bị chép tay ở `src/pages/index.astro` và `BaseLayout.astro` → dễ lệch nhau | cả hai file | Thấp |

---

## Chiến lược: goriant.com nên được Google hiểu là gì

Site đang có 3 loại nội dung, mỗi loại kéo một nhóm người khác nhau. Mỗi loại cần **một trang hub mạnh** và
liên kết nội bộ dồn về hub đó.

| Trụ | Người tìm | Hub | Từ khoá đích (ví dụ) |
|---|---|---|---|
| **A. Game chơi trên trình duyệt** | người chơi | `/en/games/`, `/vi/games/` | `free browser games no download`, `free co-op browser games`, `play snake 3d online`, `maze game online`, VI: `game online không cần tải`, `game chơi trên trình duyệt` |
| **B. Tutorial làm game** | dev (Godot, Three.js, WebSocket) | trang chủ đề mới (P2) | `godot 4 fog of war`, `godot hitbox hurtbox`, `godot autoload event bus`, `three.js snake game tutorial`, `browser game multiplayer websocket` |
| **C. Devlog / build in public** | fan, cộng đồng indie | `/en/blog/`, `/en/now/` | `<tên game> devlog`, `indie game devlog`, `goriant` |

Ưu tiên: **A** (ra người chơi thật, có quảng cáo/shop) → **B** (traffic ổn định, dễ có backlink tự nhiên) → **C**
(chỉ cần đúng tên game + brand, không chạy theo volume).

Trụ B là cơ hội bị bỏ quên: 4 bài tutorial hiện có là 4 bài dài nhất site (2.200–3.300 chữ), đúng loại Google
thích, nhưng không có hub, không có tác giả, không có link từ home.

---

## P0 — Kỹ thuật, sửa nhanh (~1 buổi)

- [ ] **W0.1 Redirect www + HTTPS.** Cloudflare → SSL/TLS → Edge Certificates: bật **Always Use HTTPS**.
  Nếu SSL mode đang là **Flexible** thì đổi sang **Full**: với Flexible, GitHub Pages nhận request http nên trả
  `Location: http://…` (đúng hiện tượng đang thấy).
  Rules → Redirect Rules: `www.goriant.com/*` → `https://goriant.com/${1}` (301, giữ query).
  Kiểm tra: `curl -sI https://www.goriant.com/en/` phải ra **1** lần 301 thẳng tới `https://goriant.com/en/`;
  `curl -sI https://goriant.com/en` không được có `http://` trong `Location`.
- [ ] **W0.2 Trang 404 riêng** `src/pages/404.astro` dùng `BaseLayout` + `noindex`: 1 câu xin lỗi, ô tìm kiếm
  (Pagefind đã có), 3 game nổi bật, 3 bài mới, link về `/en/` và `/vi/`. Chọn ngôn ngữ theo `location.pathname`
  (GitHub Pages chỉ phục vụ 1 file `404.html`).
- [ ] **W0.3 Title + description home theo ngôn ngữ.** Truyền `title`/`description` từ `en/index.astro` và
  `vi/index.astro` (`titleSuffix={false}`):
  - EN: `Goriant — Free Browser Games & Indie Game Devlogs` (~50)
  - VI: `Goriant — Game Chơi Trên Trình Duyệt & Nhật Ký Làm Game` (~55)
  - Description nêu tên 3 game chơi được + "free, no download" + "Godot / Three.js tutorials".
- [ ] **W0.4 H1 home có từ khoá.** Giữ giọng thân thiện nhưng H1 là câu mô tả site, lời chào xuống `<p>`:
  - EN: `Free browser games, built in public` · VI: `Game miễn phí trên trình duyệt, làm công khai từng bước`
  - Ngay dưới H1: dải 3 game nổi bật (link trang game, không phải `/play/`) + 1 dòng link tới hub tutorial (P2).
  - Dọn `import Footer from ".../Header.astro"` thừa ở `en/index.astro`.
- [ ] **W0.5 Alt ảnh hero bài blog** = `heroAlt` trong frontmatter (thêm field vào `content.config.ts`),
  fallback về `title`. Không để `alt=""` cho ảnh có nội dung.
- [ ] **W0.6 Font tự host.** Bỏ link Google Fonts Poppins, dùng `@fontsource` (đã có Be Vietnam Pro, thêm
  `@fontsource/poppins` nếu vẫn cần) với `font-display: swap`; preload 1 file woff2 chính. Bớt 2 kết nối ngoài.
- [ ] **W0.7 Nhúng `goriant-cloud.js` 1 lần** (chuyển vào `BaseLayout`, các component chỉ dùng
  `window.goriantCloud`). Bỏ `?v=<timestamp mỗi build>` → dùng hash nội dung để cache được lâu.
- [ ] **W0.8 GIF → WebP/MP4.** `neon-survivor-gameplay.gif` → `.webp` (đã có) hoặc `<video autoplay muted loop
  playsinline>` MP4 ~300 KB; tương tự `snake-3d-gameplay.gif`. Giữ `width`/`height` để không nhảy layout.
- [ ] **W0.9 `Organization` gộp 1 chỗ** (export từ `src/lib/seo.ts`, dùng ở cả `index.astro` và `BaseLayout`),
  thêm `sameAs`: itch.io, CrazyGames, GitHub, Ronin (nếu có trang). Thêm `alternateName: "Goriant Gaming"` (tên
  fanpage) để Google nối 2 tên này — khác với trường hợp tên game, đây là cùng 1 thực thể.

## P1 — Hub game + trang game (trụ A, tác động lớn nhất)

- [x] **W1.1 Hub `/en/games/` thành trang đích "free browser games".**
  - Title EN: `Free Browser Games — Play Online, No Download | Goriant`
  - Title VI: `Game Online Miễn Phí Trên Trình Duyệt | Goriant` (bản dài 62 ký tự bị cắt; "không cần tải" chuyển xuống description)
  - H1 có cụm `free browser games` / `game chơi trên trình duyệt`; 1 đoạn intro 80–120 chữ (chơi ngay, không cài,
    chạy trên điện thoại, co-op).
  - Nhóm theo thể loại bằng H2 (Co-op & action / Puzzle / Arcade / Đang phát triển) — mỗi H2 là 1 từ khoá.
  - Schema `CollectionPage` + `ItemList` (mỗi item = URL trang game, `position`).
  - Game chưa chơi được (`your-city`, `sprint-hero`) xuống nhóm "Coming soon" cuối trang.
- [~] **W1.2 Mỗi trang game tối thiểu ~300 chữ thật** theo khung đã làm cho Neon (S2 trong `seo-task.md`):
  intro có từ khoá → How to play (phím/cảm ứng) → điểm đặc biệt → ảnh chụp thật (JPG/WebP, alt mô tả) →
  "Behind the game" link 2–3 devlog → FAQ ngắn. Thứ tự làm theo khả năng có người tìm:
  1. **Snake 3D** — `snake 3d online`, `3d snake game browser` (từ khoá có volume, ít game web làm tốt)
  2. **Maze Escape** — `maze escape game online`, `maze game with fog of war`
  3. **AlcheCode TD** — `alchemy tower defense`, `tower defense browser game`
  4. **Juice Fruit**, **Hearth**, **Echoes of Memory**
- [x] **W1.3 `seoTitle` cho từng game** (field đã có trong `games.ts`): `<Tên> — <thể loại> Online Free`,
  vd `Snake 3D — Classic Snake Game in 3D, Play Free Online`. VI tương tự.
- [x] **W1.4 Thống nhất tên**: chọn `Snake 3D` và `Maze Escape` (có dấu cách — đúng cách người gõ) ở `games.ts`,
  H1, schema, title devlog. Giữ slug URL cũ (đừng đổi URL).
- [x] **W1.5 Trang chưa có gì để chơi** (`your-city`: `playable: false`, 67 chữ): `noindex` cho tới khi có bản
  chơi hoặc ≥300 chữ; bỏ khỏi sitemap. Tránh Google đánh giá cả nhóm `/games/` là mỏng.
- [~] **W1.6 Ảnh raster cho mỗi game**: 1 screenshot JPG/WebP 1200×630 làm `og:image` + ảnh schema `screenshot`;
  SVG chỉ giữ làm hình trang trí trên card.
- [x] **W1.7 Breadcrumb** `Home › Games › <game>` (UI + `BreadcrumbList`) trên trang game và trang devlog của game.
- [x] **W1.8 Description trang devlog game** ≥120 ký tự, có tên game + "devlog" + 1 điểm nhấn
  (vd "Snake 3D devlog: camera, sound and Three.js tricks behind a classic snake game in 3D.").

### Kết quả P1 (2026-12-16)

- W1.1: `src/lib/games-seo.ts` (title, description, `CollectionPage` + `ItemList`), H1 + intro mới và đoạn
  "Play free online games, no download" cuối trang, H2 theo thể loại (`Action games`, `Strategy & tower defense games`…)
  ở `categories[].h2`, hàng "Coming soon" cho game chưa chơi được.
  **Thêm ngoài kế hoạch:** thẻ game trên hub trước chỉ link tới `/play/` (noindex), nên trang game gần như không
  nhận link nội bộ. Giờ ảnh thẻ → chơi, tên game → trang game (`GameCard.astro`).
- W1.2: hướng dẫn + FAQ (EN+VI) ở `src/data/guides/{snake-3d,maze-escape,alchecode-td,juice-fruit}.ts`, lấy dữ
  kiện từ build game và devlog. Trang game giờ 450–840 chữ (trước 67–110). Mục "From the devlog" (4 bài mới nhất
  của game) tự hiện trên mọi trang game. **Còn lại:** Hearth và Echoes of Memory (~120 chữ) — chưa đủ dữ kiện về
  gameplay để viết, cần anh cho thông tin (phím, cơ chế, số màn).
- W1.3: `seoTitle` + `seoDesc` + `tagline` cho Snake 3D, Maze Escape, AlcheCode TD, Juice Fruit, Hearth, Echoes.
- W1.4: `Snake3D` → `Snake 3D`, `MazeEscape` → `Maze Escape` trong `games.ts`. Title các bài devlog cũ vẫn còn
  `Snake3D` → làm ở W2.5. `devlog.key: "Snake3D"` giữ nguyên (khớp frontmatter).
- W1.5: `GameDetailPage` noindex khi `playable: false` (your-city, sprint-hero); `astro.config.mjs` bỏ các trang đó
  khỏi sitemap (đọc thẳng `games.ts`).
- W1.6: `scripts/game-seo-assets.mjs` tạo `{snake-3d,maze-escape,juice-fruit}-og.jpg` + `-screenshot.jpg` và
  `snake-3d-gameplay.webp` (164 KB, GIF 1 MB). **Còn lại:** AlcheCode TD, Hearth, Echoes chưa có ảnh chụp thật
  (chỉ SVG/emoji) → cần chụp màn hình game rồi thêm vào `GAMES` trong script.
- W1.7: breadcrumb UI + `BreadcrumbList` trên trang game và trang devlog game.
- W1.8: intro devlog mới cho mọi game; title trang devlog đổi thành `<Game> Devlog` / `Devlog <Game>`.
- Phát hiện: `src/content/blog-vi/juice-fruit-day-1.md` có nội dung là devlog #1 của **Maze Escape** (chép nhầm),
  description cũng nói về Maze Escape → cần viết lại hoặc ẩn bài.

## P2 — Trụ tutorial (trụ B)

- [x] **W2.1 Trang hub chủ đề được index** (khác tag — tag vẫn noindex): `/en/tutorials/` (+ VI) liệt kê tutorial,
  nhóm H2 `Godot 4` / `Three.js` / `Multiplayer & networking`. Mỗi nhóm 1 đoạn giới thiệu thật (không chỉ list).
  Thêm vào header/footer và home.
- [~] **W2.2 Trang About + tác giả.** `/en/about/` (+ VI): ai làm Goriant, làm game gì, công cụ (Godot, Three.js),
  link GitHub/itch/YouTube, ảnh thật. Đổi `author` trong `BlogPosting` từ `Organization` sang `Person`
  (`name`, `url` = trang About, `sameAs`) — giữ `publisher` là Organization. Hiện byline dưới H1 bài viết.
- [ ] **W2.3 Code mẫu có repo GitHub** cho mỗi tutorial (link "Full source on GitHub" đầu bài). Repo là nguồn
  backlink tự nhiên + dev hay tìm "github" kèm từ khoá.
- [~] **W2.4 Tutorial mới tách từ devlog có sẵn** (mỗi bài = 1 vấn đề cụ thể người ta hay Google):
  - `Godot 4 hitbox vs hurtbox: collision layers and masks explained` (đã có nội dung trong maze devlog #6 —
    devlog đó đang có title gần đúng, nên biến thành tutorial hẳn và link devlog cũ sang)
  - `Godot 4 difficulty settings / player lives & HUD` (maze devlog #8)
  - `Three.js camera that fits the whole board (orthographic/perspective fit)` (snake devlog #3)
  - `Adding sound to a Three.js game with Web Audio` (snake devlog #2)
  - `Shipping an HTML5 game to CrazyGames: SDK, ads, checklist` (neon devlog #3 — rất ít bài viết thật về việc này)
  - `Making a game trailer for free` (neon devlog #4)
  Mỗi bài: title dạng câu hỏi/hướng dẫn, code chạy được, ảnh/GIF kết quả, link về game demo (= người chơi mới).
- [x] **W2.5 Bài devlog cũ**: sửa title lỗi (#15 ở bảng trên) theo mẫu `<Game> Devlog #N: <điều làm được>`,
  bỏ emoji đầu title (emoji chỉ để trong H1/nội dung nếu thích). Không đổi slug.

### Kết quả P2 (2026-12-16)

- W2.1: `/en/tutorials/` + `/vi/tutorials/` (`TutorialsPage.astro`): mọi bài có tag `tutorial`, nhóm H2 Godot 4 /
  Three.js / Multiplayer & networking / Publishing HTML5 games, mỗi nhóm 1 đoạn giới thiệu, schema `CollectionPage`
  + `ItemList`. Link ở header (desktop + mobile), footer và nút trên home.
- W2.2: `/en/about/` + `/vi/about/` (`AboutPage.astro`, schema `AboutPage`), link ở menu mobile + footer.
  `author` của `BlogPosting` lấy từ `src/data/author.ts`: hiện vẫn là Organization (có `url` = trang About).
  **Cần anh làm:** điền `author.name` (và `image` nếu muốn ảnh) → mọi bài tự chuyển sang `Person`, hiện byline
  "By …" và khối tác giả trên trang About. Mình không tự điền tên để không bịa thông tin cá nhân.
- W2.3: chưa làm (tạo repo GitHub công khai cho code tutorial là việc của anh).
- W2.4: bài mới `tutorial-publish-html5-game-crazygames` (EN+VI, ~2.200 chữ, API SDK lấy đúng từ
  `goriant-portal.js` + `neon-survivor/src/portal`). Devlog Maze Escape #6 vốn đã là bài hitbox/hurtbox (seoTitle
  đúng từ khoá) → gắn tag `tutorial` để vào hub thay vì viết bài trùng. **Còn lại:** difficulty/HUD (maze #8),
  camera fit (snake #3), Web Audio (snake #2), trailer miễn phí (neon #4).
- W2.5: thêm `seoTitle` dạng `<Game> Devlog #N: …` cho maze #1/#3/#5, snake #1 (EN+VI), bài fanpage EN; sửa
  "Finally Work" → "Finally Works". H1 giữ nguyên (kể cả emoji).

## P3 — Liên kết nội bộ & nội dung tiếng Việt

- [x] **W3.1 Quy tắc link**: mỗi devlog link về trang game (anchor = tên game + thể loại, không phải "here");
  mỗi tutorial link về hub tutorial + game demo; trang game link 2–3 devlog/tutorial liên quan.
  Kiểm tra bằng script: liệt kê bài không có link tới `/games/<slug>/`.
- [x] **W3.2 Thị trường VI ít cạnh tranh** — tận dụng: tutorial Godot/Three.js tiếng Việt gần như không có đối thủ.
  Ưu tiên dịch 4 tutorial (đã có VI) + mọi tutorial mới ở W2.4 sang VI. Các bài VI chưa có bản EN
  (`juice-fruit-day-1`) hoặc ngược lại (`maze-escape-devlog-06` VI đang `canonicalTo: en`) → dịch hẳn khi có thời gian.
- [x] **W3.3 Privacy policy app** (`privacy-policy`, `snake-3d-privacy-policy`): chuyển sang `/en/legal/…`
  (301 từ URL cũ qua `_redirects`/meta refresh), `unlisted` khỏi blog list. Giữ index (Play Store cần URL sống),
  nhưng không lẫn vào danh sách devlog.

### Kết quả P3 (2026-12-16)

- W3.1: `scripts/seo-link-check.mjs` kiểm tra mọi bài: bài về game phải link tới trang game (chỉ trang được index:
  chơi được, có trang, đúng ngôn ngữ), bài tutorial phải link tới `/tutorials/`, cấm anchor "here"/"tại đây".
  Lúc đầu 26 bài vi phạm (toàn bộ devlog Maze Escape, Snake 3D #2, 4 tutorial, EN+VI) → thêm đoạn link cuối bài với
  anchor nêu tên game + thể loại. Giờ 0 vi phạm. Chạy lại script mỗi khi đăng bài mới.
- W3.2: `juice-fruit-day-1` viết lại hẳn (EN+VI): bản cũ là nội dung devlog #1 của Maze Escape. Dữ kiện lấy từ
  build game: lưới 4×4 / 8 cặp, 45 s ở màn 1 bớt 3 s mỗi màn (tối thiểu 15 s), bộ thẻ cá từ màn 5. Bản EN bỏ
  `canonicalTo` → thành bài thật. `maze-escape-devlog-06` dịch hẳn sang tiếng Việt, bỏ `canonicalTo: en`.
  Không còn bài nào là bản sao chưa dịch. 4 tutorial cũ và bài CrazyGames đã có VI từ trước.
- W3.3: không chuyển URL. Hai trang privacy đã `unlisted: true` (không hiện trong blog, RSS, tag); GitHub Pages không
  có 301 thật, đổi URL chỉ để lại meta refresh và rủi ro làm hỏng link trên Play Store. Giữ nguyên là an toàn hơn.
- Phát hiện: trong game Juice Fruit, logo màn chơi vẫn ghi **"TASTY TWIN"** (tên cũ), title tab là
  "Tasty Twin - Phaser 3" → nên đổi thành Juice Fruit (cùng bài học "một tên duy nhất" của Neon Survivor).

## P4 — Backlink & phân phối (toàn site, ngoài Neon)

- [ ] **W4.1 Cross-post tutorial** lên dev.to / Hashnode / Medium với `canonical_url` trỏ về goriant.com.
- [ ] **W4.2 Cộng đồng đúng chủ đề**: Godot forum / r/godot (showcase + tutorial), Three.js forum "Showcase",
  r/threejs, r/gamedev (Screenshot Saturday), Viblo / Spiderum / nhóm Godot Việt Nam cho bài VI.
- [ ] **W4.3 Hồ sơ studio** có link goriant.com: itch.io profile, IndieDB, GitHub org README, YouTube "About",
  Facebook fanpage, CrazyGames developer page. Đồng bộ tên "Goriant" + mô tả 1 câu giống nhau.
- [ ] **W4.4 Snake 3D / Maze Escape lên portal** (itch.io, Newgrounds, CrazyGames nếu đạt chuẩn) như đã làm với
  Neon — mỗi portal = 1 backlink + người chơi.

## P5 — Đo lường

- [ ] **W5.1 Search Console**: nộp lại `sitemap-index.xml` sau P0/P1; Pages → xem "Crawled – currently not indexed"
  và "Duplicate" (đặc biệt `/en/` vs `/vi/` home sau khi sửa title).
- [ ] **W5.2 Bing Webmaster Tools** (import từ GSC, 5 phút) + **IndexNow**: ping khi build có bài mới
  (Bing/Yandex/Cốc Cốc… dùng; ChatGPT search dùng index Bing).
- [ ] **W5.3 Core Web Vitals**: PageSpeed Insights cho `/en/`, `/en/games/`, 1 trang game, 1 bài blog — trước và
  sau W0.6–W0.8. Mục tiêu LCP < 2,5 s mobile.
- [ ] **W5.4 KPI theo tháng** (ghi vào cuối file này):
  | Chỉ số | Hiện tại | Mục tiêu 3 tháng |
  |---|---|---|
  | Trang được index (GSC) | ? | ≥ 90% URL trong sitemap |
  | Click organic / tháng (toàn site) | ? | ×3 |
  | Query "goriant" vị trí | ? | #1 (sitelinks) |
  | Query nhóm tutorial vào top 20 | ? | ≥ 5 |
  | `game_play` nguồn `google / organic` (GA4) | ? | tăng đều theo tháng |

---

## Thứ tự làm đề xuất

1. **Tuần 1**: P0 toàn bộ (W0.1–W0.9) — chủ yếu cấu hình + sửa layout, không cần viết nội dung.
2. **Tuần 1–2**: W1.1 (hub game) + W1.3–W1.5 (title, tên, noindex trang trống).
3. **Tuần 2–4**: W1.2 nội dung trang Snake 3D → Maze Escape → AlcheCode TD; W2.2 trang About.
4. **Tuần 3–6**: W2.1 hub tutorial + 2–3 bài W2.4 (bắt đầu từ hitbox/hurtbox và CrazyGames checklist) + W4.1.
5. **Liên tục**: W3.1 mỗi bài mới, W5 mỗi tháng — query nào ở vị trí 8–20 thì thêm H2/đoạn cho nó.

## Nhật ký

- 2026-12-16: tạo file từ audit (code + 100 URL live).
- 2026-12-16: làm P1 (xem "Kết quả P1"). Commit `3484249` trên nhánh `seo-web-p1`.
- 2026-12-16: làm P2 (xem "Kết quả P2"). PR #74 merged + deployed.
- 2026-12-16: làm P3 (xem "Kết quả P3"). Build OK.
