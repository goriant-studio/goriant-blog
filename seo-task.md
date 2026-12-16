# Neon Survivor — SEO Tasks

Nguồn: review `goriant-blog/` + `neon.goriant.com` ngày 2026-12-15 (cập nhật cùng ngày: thống nhất tên game).
Trang cần lên top: `https://goriant.com/en/games/neon-survivor/` và `/vi/games/neon-survivor/`.
Bản chơi: `https://neon.goriant.com` (code ở `goriant-tasty-twin/neon-survivor/`, không phải repo này).

## Quyết định: chỉ một tên — **Neon Survivor**

Bỏ hẳn "NEON PROTOCOL: SWARM" / "Neon Protocol" ở mọi chỗ người chơi và Google nhìn thấy: title, meta, menu game,
share card, link mời co-op, schema, itch.io, CrazyGames. **Không** dùng làm phụ đề, **không** để `alternateName`.
Lý do: Google gom tín hiệu (link, click, mention) về một thực thể duy nhất; hai tên làm loãng sức mạnh của nhau,
và CrazyGames yêu cầu tên trong game trùng tên trang game.

## Hiện trạng

Đã có: canonical, hreflang EN/VI, sitemap có lastmod, JSON-LD `VideoGame`, `/play/` và `/neon/` noindex,
Search Console `sc-domain:goriant.com` đã verify, itch.io splash page.

Vấn đề (đã kiểm tra trên bản live):

| # | Vấn đề | Ở đâu |
|---|---|---|
| 1 | Tên cũ "NEON PROTOCOL: SWARM" còn ở 2 repo (danh sách ở S0.0) | cả hai repo |
| 2 | Title chỉ là `Neon Survivor \| Goriant`, không có từ khoá nào | `GameDetailPage.astro` (title = `game.name`) |
| 3 | `game.image` là SVG nên og:image rơi về `goriant-og.jpg` chung của studio, share link không ra ảnh game | `games.ts` → `BaseLayout.astro` |
| 4 | neon.goriant.com: `og:image="./og-banner.svg"` (tương đối + SVG), không canonical, không JSON-LD | `neon-survivor/index.html` |
| 5 | Trang game mỏng: 1 đoạn intro + 5 gạch đầu dòng | `games.ts` |
| 6 | GIF gameplay 2,2 MB, làm chậm LCP | `public/images/neon-survivor-gameplay.gif` |
| 7 | Schema thiếu `playMode`, `offers`, `screenshot`, `datePublished`, `numberOfPlayers` | `GameDetailPage.astro` |

### Cảnh báo: tên "Neon Survivor" bị trùng

Google "Neon Survivor" ra ít nhất 5 game khác: *Neon Survivor: Overclock* (Playgama), *Neon Survivor: 3-Min Rush*,
*Cyberpunk Neon Survivor* (Steam), *Neon City Survivor* (Steam), *Neon Survivors* (Steam), và vài bản itch.io.
→ Từ khoá trơn `neon survivor` là mục tiêu **dài hạn**. Trước mắt, chiếm các cụm **"neon survivor" + đặc điểm riêng**
(co-op, online, browser, laser tether) — game khác không cạnh tranh được những cụm này. Sau đó traffic + backlink
sẽ kéo cả từ khoá trơn lên.

---

## Bộ từ khoá (xếp theo độ dễ tìm ra game)

Volume là **ước lượng** (chưa có Keyword Planner). Sau 4 tuần lấy số thật ở Search Console → Queries và sửa bảng.

### Tầng 1 — Tên game + đặc điểm (ưu tiên cao nhất, dễ chiếm top 1)

Người đã nghe tên game (từ Reddit, Facebook, bạn rủ) gõ những cụm này. Phải là kết quả #1 của mình, không phải
"Neon Survivor" của người khác.

| Từ khoá | Đặt ở đâu |
|---|---|
| **neon survivor co-op** | title, H1 phụ, đoạn đầu |
| **neon survivor online** / **play neon survivor online free** | title, description |
| **neon survivor browser game** | description, đoạn đầu |
| **neon survivor multiplayer** | H2 co-op, FAQ |
| **neon survivor laser tether** | H2 co-op, alt ảnh |
| **neon survivor goriant** | footer, schema `publisher`, itch.io |
| VI: **neon survivor chơi online**, **game neon survivor** | title, description bản VI |

### Tầng 2 — Từ khoá thể loại, ít đối thủ (kéo người chưa biết game)

| Ngôn ngữ | Từ khoá | Volume | Độ khó | Vì sao |
|---|---|---|---|---|
| EN | **co-op survivors-like browser game** | TB | thấp | Rất ít survivors-like có co-op chạy trên web; trang 1 hiện toàn trang tag itch.io |
| EN | **bullet heaven browser game** | TB | thấp–TB | Dân chơi thể loại này dùng đúng từ "bullet heaven" |
| EN | **multiplayer bullet heaven** | thấp–TB | thấp | Cụm ngách, khớp đúng game |
| EN | **2 player survival game online** | TB | TB | Người rủ bạn chơi cùng hay gõ |
| VI | **game bắn quái co-op online** | TB | thấp | Gần như không có trang VI nào nhắm |
| VI | **game sinh tồn chơi với bạn bè trên web** | thấp | rất thấp | Như trên |
| VI | **game bắn quái không cần tải** | TB | thấp | Cách người Việt hay gõ |

### Tầng 3 — Volume lớn, cạnh tranh cao (nhắm bằng bài blog, không nhắm bằng trang game)

- `games like vampire survivors online free` / `game giống vampire survivors`
- `free online co-op games no download` / `game online 2 người không cần tải`
- `roguelite browser game`
- `cyberpunk survival game browser`

### Không nhắm

`neon survivor` trơn trong 2 tháng đầu (xem cảnh báo), `vampire survivors` (tên game khác), `cyberpunk game` (quá rộng),
mọi biến thể "neon protocol" (đã bỏ tên).

---

## P0 — Quick wins (repo này, ~1 buổi)

- [x] **S0.0 Đổi hết tên cũ thành "Neon Survivor".** (2026-12-15: xong trong code, chưa commit/deploy. Pill mới:
      "CO-OP BULLET HEAVEN" / "BẮN QUÁI CO-OP"; menu game luôn hiện NEON / SURVIVOR; tên app trên màn hình chính
      "NeonSwarm" → "Neon Survivor". `badgeMetadata.js` cũng đã đổi (trait `game` + chữ trên ảnh SVG). Giữ nguyên
      `name = "Neon Protocol Badges"` trong `NeonBadges.sol` vì là hằng số của contract đã deploy (đổi phải deploy contract mới).
      **Chưa làm:** tên trên itch.io / CrazyGames / Facebook.)
      goriant-blog:
      - `src/data/games.ts:226` pill → `"CO-OP BULLET HEAVEN"` (EN) / `"BẮN QUÁI CO-OP"` (VI); dòng 228–229 và 268–269
        bỏ "(Neon Protocol: Swarm)".
      - `src/pages/neon.astro:15-16,30` title, description, pill.
      - `src/components/legal/NeonShopTerms.astro:3,19,22,82,85,150` và `src/pages/{en,vi}/legal/neon-shop-terms.astro:6`
        → "Neon Survivor shop".
      - **Giữ nguyên** `neon-survivor-devlog-03-*.md` dòng 55, 111 (EN+VI): bài kể lại chuyện đổi tên, tên cũ là
        nội dung lịch sử.

      neon-survivor (`goriant-tasty-twin/neon-survivor/`):
      - `index.html:6-8,17,23` title, description, og/twitter title; xoá luôn `<meta name="keywords">` (Google bỏ qua).
      - `src/scenes/MenuScene.js:373-375` bỏ nhánh `crazy ? 'NEON' : 'NEON PROTOCOL'`, luôn hiện NEON SURVIVOR.
      - `src/utils/ShareCardGenerator.js:83,319,330,614` → "NEON SURVIVOR" (share card là quảng cáo miễn phí, phải đúng tên).
      - `src/i18n/en.js` + `vi.js` dòng 171, 566, 605 (link mời co-op, gift, web3).
      - `src/config/achievementRules.js:68,70`, `server/index.js:2,1176`.
      - `server/web3/badgeMetadata.js:78,116`: **cẩn thận** — metadata của badge đã mint đổi theo. Chỉ đổi nếu không
        có badge nào trên mainnet đang hiển thị tên cũ mà mình muốn giữ; nếu có, đổi cho badge mới thôi.
      - `ronin-outreach/one-pager.html:5,60` (không ảnh hưởng SEO, nhưng giữ thống nhất khi gửi đối tác).
      - Không cần sửa các file nội bộ (`study/`, `*-task.md`, `README.md`, test).

      Ngoài repo: tên trên itch.io, CrazyGames, Facebook Page, mô tả YouTube nếu có.
- [x] **S0.1 Title + description riêng cho SEO.** Thêm `page.seoTitle` / `page.seoDesc` vào `games.ts` (fallback về
      `title`/`desc`), dùng trong `GameDetailPage.astro`. Title ≤ 60 ký tự, description 140–160 ký tự.
      - EN title: `Neon Survivor — Free Co-op Bullet Heaven Game Online`
      - EN desc: `Play Neon Survivor online free: a co-op bullet heaven browser game. Link a laser tether with friends and shred endless cyber swarms. No download, works on mobile.`
      - VI title: `Neon Survivor — Game Bắn Quái Co-op Online Miễn Phí`
      - VI desc: `Chơi Neon Survivor online miễn phí trên trình duyệt: game bắn quái sinh tồn co-op, nối tia laser cùng bạn bè càn quét bầy quái vô tận. Không cần tải, chơi được trên điện thoại.`
- [x] **S0.2 H1 + dòng phụ.** H1 = "Neon Survivor"; ngay dưới là `<p>` (không thêm H1 thứ 2):
      EN "Free online co-op bullet heaven — play in your browser" / VI "Game bắn quái co-op online — chơi ngay trên trình duyệt".
      Đoạn intro đầu tiên chứa nguyên cụm `Neon Survivor is a free co-op bullet heaven browser game…`.
- [x] **S0.3 Ảnh OG 1200×630 JPG** (`public/images/neon-survivor-og.jpg`): chữ "NEON SURVIVOR" to + cảnh gameplay +
      "FREE CO-OP". Thêm field `ogImage` vào `games.ts` để BaseLayout dùng thay vì `image` (SVG vẫn dùng cho card trên site).
- [x] **S0.4 Schema VideoGame đầy đủ** trong `GameDetailPage.astro` (đọc từ `games.ts`, chỉ thêm khi có dữ liệu):
      `name: "Neon Survivor"` (không `alternateName`), `playMode: ["SinglePlayer","CoOp"]`,
      `numberOfPlayers: {"@type":"QuantitativeValue","minValue":1,"maxValue":<số thật>}`,
      `datePublished` (từ `game.date`), `screenshot` (JPG), `image` = ảnh OG JPG,
      `offers: {"@type":"Offer","price":0,"priceCurrency":"USD","availability":"https://schema.org/InStock"}`,
      `gamePlatform: ["Web browser","Mobile browser"]`, `keywords: "co-op, bullet heaven, survivors-like, browser game"`.
      **Không thêm `aggregateRating`** cho đến khi có đánh giá thật. Kiểm tra bằng Rich Results Test sau khi deploy.
- [~] **S0.5 GIF → video.** (2026-12-16: ffmpeg đã cài, có thể làm tiếp.) Xuất `neon-survivor-gameplay.mp4` + `.webm` (ffmpeg, < 500 KB) + poster JPG; preview dùng
      `<video autoplay muted loop playsinline poster>`. Giữ GIF cho itch.io.
- [x] **S0.6 Alt ảnh** chứa từ khoá tầng 1 một cách tự nhiên: vd "Neon Survivor co-op gameplay: two players linked by a
      laser tether fight a boss in the browser".

**Kết quả P0 (2026-12-15, chưa commit/deploy):**
- `games.ts`: thêm field `seoTitle`, `seoDesc`, `tagline` (trong `page`), `ogImage`, `screenshot`, `players`; preview ảnh có
  `webp`, `width`, `height`. `BaseLayout` có prop `titleSuffix` (tắt " | Goriant" khi dùng `seoTitle`). Game khác không đổi.
- Ảnh do `scripts/neon-seo-assets.mjs` tạo từ GIF: `neon-survivor-og.jpg` (69 KB), `neon-survivor-screenshot.jpg` (30 KB),
  `neon-survivor-gameplay.webp`. Trang `/neon/` cũng dùng ảnh OG mới.
- Schema thêm `screenshot`, `datePublished`, `playMode`, `numberOfPlayers` (1–4, theo `MAX_PLAYERS_PER_ROOM` mặc định),
  `offers` giá 0 (áp dụng cho mọi game vì đều miễn phí), `sameAs` lấy từ mọi store.
- **S0.5 làm một phần:** máy không có ffmpeg nên dùng WebP động qua `<picture>` (GIF làm fallback): 2,26 MB → 1,27 MB
  (−44%), có `width`/`height` chống nhảy layout. Muốn < 500 KB vẫn cần MP4/WebM: cài ffmpeg rồi làm tiếp.
- Sau deploy: Rich Results Test cho 2 trang game, Facebook Sharing Debugger để làm mới ảnh share, Request indexing.

## P1 — neon.goriant.com (repo neon-survivor)

- [x] **S1.1 Title:** `Neon Survivor — Free Co-op Bullet Heaven Game Online` (giống trang goriant.com là được; đây là
      trang chơi, không tranh nhau vì nội dung khác).
- [x] **S1.2** `og:image` tuyệt đối, JPG: `https://goriant.com/images/neon-survivor-og.jpg`; thêm `og:url`,
      `og:site_name="Goriant"`, `twitter:card=summary_large_image`.
- [x] **S1.3** `<link rel="canonical" href="https://neon.goriant.com/">`.
- [x] **S1.4** JSON-LD `VideoGame` giống S0.4, `url` = neon.goriant.com, `sameAs` = trang goriant.com + itch.io + CrazyGames.
- [x] **S1.5** Một khối HTML thật (ngoài canvas, crawl được) dưới game hoặc trong `<noscript>`: 1 câu mô tả chứa
      "Neon Survivor is a free co-op bullet heaven browser game" + link "About & devlog" → `goriant.com/en/games/neon-survivor/`.
- [x] **S1.6** Kiểm tra `neon.goriant.com` có trong Search Console (domain property `sc-domain:goriant.com` đã bao gồm subdomain).

**Kết quả P1 (2026-12-15):** `index.html` có canonical, `og:url`, `og:site_name`, og/twitter image là JPG tuyệt đối
trên goriant.com, JSON-LD `VideoGame` (`sameAs` → trang goriant.com + itch.io) và khối `<noscript>` có H1 + link
"About Neon Survivor, guide & devlog". Canonical, JSON-LD và `<noscript>` nằm giữa `<!-- seo:start -->`/`<!-- seo:end -->`,
`vite.config.js` xoá khối này khỏi bản cổng (CrazyGames cấm link ra ngoài). S1.6 còn mở: kiểm tra trong Search Console sau deploy.

## P2 — Nội dung trang game (tác động lớn nhất)

Mục tiêu: 800–1200 từ mỗi ngôn ngữ. Thêm vào `games.ts` dạng section, hoặc tách MDX
`src/content/game-pages/neon-survivor.{en,vi}.mdx` nếu dài. Mỗi mục là một H2, mỗi H2 chứa một từ khoá:

- [x] **S2.1** `How to play Neon Survivor` / `Cách chơi Neon Survivor` — bàn phím và cảm ứng.
- [x] **S2.2** `Neon Survivor co-op: play with friends online` / `Chơi Neon Survivor co-op với bạn bè` — tạo phòng,
      nhập mã, Laser Tether. → tầng 1 `neon survivor co-op/multiplayer` + tầng 2 `co-op survivors-like browser game`.
- [x] **S2.3** `Weapons & elemental reactions` / `Vũ khí & phản ứng nguyên tố` — bảng Lửa / Băng / Điện + Overclock.
- [x] **S2.4** `Bosses` — tên, cách đánh.
- [x] **S2.5** `FAQ` (`<details>`; có thể thêm schema `FAQPage` nhưng đừng trông vào rich result):
      Is Neon Survivor free? / Can I play Neon Survivor on mobile? / How do I play Neon Survivor with a friend? /
      Is there single player? (AI Wingman) / Do I need to download anything?
- [x] **S2.6** `A co-op game like Vampire Survivors` — 1 đoạn ngắn nêu điểm khác (co-op, tether, chạy trên web).

**Kết quả P2 (2026-12-15):** nội dung ở `src/data/guides/neon-survivor.ts` (EN + VI, đối chiếu với `gameData.js`,
`en.js`, `en.data.js` của game), render bởi `GameDetailPage.astro` qua field mới `page.guide` (type `GuideSection`:
H2 + đoạn + bảng + danh sách + FAQ). 8 mục: cách chơi + bảng điều khiển, co-op, lớp drone, phản ứng nguyên tố,
vũ khí & tiến hoá, boss, so sánh Vampire Survivors, FAQ (6 câu, có schema `FAQPage`). Khoảng 1.100–1.300 từ mỗi
ngôn ngữ. Khi game đổi số liệu (số người/phòng, hệ số phản ứng, boss) thì sửa file guide theo.

## P3 — Bài blog kéo traffic tầng 2–3

Mỗi bài link về trang game, anchor chứa từ khoá tầng 1 (vd "Neon Survivor, a co-op bullet heaven"), không dùng
"click here" / "chơi ngay" trơn.

- [x] **S3.1** EN: `Best free co-op browser games to play with friends (2026)` — liệt kê cả game khác, Neon Survivor ở đầu.
- [x] **S3.2** VI: `Top game chơi với bạn bè trên trình duyệt, không cần tải (2026)`.
- [x] **S3.3** EN: `Games like Vampire Survivors you can play in your browser`.
- [x] **S3.4** EN+VI: `Neon Survivor elemental reactions guide` / `Hướng dẫn phản ứng nguyên tố Neon Survivor`.
- [x] **S3.5** Sửa 4 bài devlog (`neon-survivor-devlog-01..03`, `neon-survivor-ban-tru-duoc-bao-lau`, EN+VI):
      link đầu tiên về trang game có anchor kiểu "co-op bullet heaven Neon Survivor" / "game bắn quái co-op Neon Survivor".

**Kết quả P3 (2026-12-15), 3 bài song ngữ hẹn giờ, mỗi tuần một bài (deploy hằng ngày tự đăng):**
- 16/12 `neon-survivor-elemental-reactions-guide` (S3.3).
- 23/12 `free-browser-games-to-play-with-friends` (S3.1 + S3.2 gộp thành một cặp EN/VI): Neon Survivor, Gartic Phone,
  skribbl.io, Codenames, Smash Karts.
- 30/12 `games-like-vampire-survivors-in-browser` (S3.4, thêm bản VI cho `game giống vampire survivors`): Neon Survivor,
  bản trình duyệt Vampire Survivors trên itch.io, Void Descent, trang tag itch.io.
- Bài sau chỉ link về bài trước (không link tới bài chưa lên). Lúc đăng, `publish-posts.mjs` sẽ báo follower và đăng Facebook/Discord như thường lệ.
- S3.5: dòng 👉 đầu tiên trong 4 bài Neon (EN+VI) có thêm link về trang game, anchor chứa từ khoá; sửa "Neon Survivor:
  Protocol Swarm" còn sót trong bài "bắn trụ được bao lâu"; rút gọn description quá 160 ký tự của các bài Neon.
- Bài 16/12 có link `#co-op` tới mục co-op của trang game: cần PR P2 (goriant-blog#65) merge trước ngày đó.

## P4 — Backlink & phân phối

Mọi nơi đều dùng đúng tên **Neon Survivor** và link về `goriant.com/en/games/neon-survivor/`.

- [~] **S4.1** CrazyGames (devlog 03 đã chuẩn bị), Newgrounds, GameDistribution; thêm URL vào `stores` → tự vào `sameAs`.
- [x] **S4.2** itch.io: tag `bullet-heaven`, `co-op`, `survivors-like`, `multiplayer`, `browser`, `cyberpunk`;
      "Multiplayer: Server-based"; tên trang đúng "Neon Survivor".
- [~] **S4.3** Reddit: r/WebGames, r/playmygame, r/IndieGaming, r/survivorslikes — GIF + link trang goriant.com.
- [x] **S4.4** Trailer 30–60 s trên YouTube, title `Neon Survivor — Free Co-op Bullet Heaven Browser Game (Trailer)`,
      nhúng vào trang game + schema `VideoObject` (`thumbnailUrl`, `uploadDate`, `embedUrl`).
- [~] **S4.5** Nhóm Facebook game Việt / Voz: post bản VI, link `/vi/games/neon-survivor/`.

**Kết quả P4 (2026-12-15): phần code xong, phần đăng/upload là việc của anh.** Mọi nội dung copy sẵn ở
`seo-distribution-kit.md` (mỗi link có UTM riêng):
- S4.1: CrazyGames đã đủ build + ảnh + video + listing (`neon-survivor/store/crazygames/`), chỉ chờ anh điền payout và
  submit. GameDistribution cần game id rồi build. Poki phải apply trước. **Newgrounds chưa có build** (cần build solo
  không SDK cổng) → task cho repo game. Link nào lên thì thêm vào `stores`, tự vào `sameAs`.
- S4.2: tên, tagline, 10 tag, mục multiplayer, link có UTM và đoạn mô tả mới cho trang itch.io.
- S4.3: thêm r/playmygame vào `src/data/channels.ts`; bài launch cho r/WebGames và r/playmygame; bài theo từng blog
  post vẫn lấy từ `distribution-pack.mjs`. Cần tạo tài khoản Reddit và điền `reddit.account` trước.
- S4.4: dùng luôn `preview-landscape-1080p.mp4` (18,5 s) làm trailer; title/mô tả/tag YouTube có sẵn. Code đã hỗ trợ
  field `trailer` trong `games.ts`: điền id YouTube là trang game tự nhúng video + schema `VideoObject`.
- S4.5: bài tiếng Việt cho nhóm Facebook / Voz.
- Các ô S4.x để mở cho tới khi anh đăng xong.

**Cập nhật P4 (2026-12-16):**
- S4.1 [~]: CrazyGames đã submit 15/12, đang chờ duyệt. Newgrounds, GameDistribution, Poki chưa làm.
- S4.2 [x]: trang itch.io đã đổi tên, tag, mô tả và ảnh bìa mới.
- S4.3 [~]: đã đăng r/WebGames (link post tới `/play/`). Còn r/playmygame, r/IndieGaming, r/survivorslikes; điền
  `reddit.account` + `lastPosted` trong `channels.ts`.
- S4.4 [x]: trailer 60 s https://www.youtube.com/watch?v=tSVV6YcUsZY (làm bằng `neon-survivor/store/trailer/`), nhúng
  trên trang game với schema `VideoObject` (goriant-blog#70), công bố ở Devlog #4. Kênh đổi thành **Goriant Gaming**
  (@goriantgaming) với banner + avatar mới (`brand/youtube/`), link trên site và `sameAs` của Organization đã trỏ về
  kênh (goriant-blog#71). 3 Shorts dọc (tether, reactions, boss) đã dựng bằng `build-shorts.mjs`, chờ đăng.
- S4.5 [~]: đã đăng Voz box PC Gaming, đang chờ mod duyệt (link trong `seo-distribution-kit.md`). Nhóm Facebook chưa đăng.

## P5 — Đo lường

- [x] **S5.1** Search Console → Performance, lọc page `/games/neon-survivor/`: ghi impressions, clicks, vị trí trung bình
      hôm nay (mốc 0); xem lại sau 4 và 8 tuần.
- [x] **S5.2** Theo dõi riêng các query chứa "neon survivor": mục tiêu top 1 cho tầng 1 trong 4 tuần, top 10 cho
      `neon survivor` trơn trong 3 tháng.
- [~] **S5.3** Sau 4 tuần: query nào ở vị trí 8–20 thì đưa vào H2 / thêm đoạn.
- [x] **S5.4** URL Inspection → Request indexing cho 2 trang game và neon.goriant.com sau mỗi lần đổi lớn.
- [x] **S5.5** GA4: `game_play` theo nguồn `google / organic` để biết SEO có ra người chơi thật không.

**Kết quả P5 (2026-12-16):**
- Theo dõi tự động: brief marketing hằng ngày có mục **SEO Neon Survivor** (Search Console của 2 trang game +
  neon.goriant.com, mọi truy vấn chứa "neon survivor" kèm vị trí, và truy vấn ở vị trí 8–20 cho S5.3) và dòng
  **game_play theo nguồn** (GA4). Cấu hình ở `SEO_FOCUS` trong `scripts/google-data.mjs`.
- S5.1 mốc 0 (28 ngày tới 13/12): 0 click, 0 lượt hiện cho cả site. Property `sc-domain:goriant.com` mới thêm
  15/12, Search Console còn báo "Processing data", nên số thật bắt đầu từ khoảng 18/12. Mốc xem lại: **13/01/2027**
  (4 tuần) và **10/02/2027** (8 tuần).
- S5.2: chưa có truy vấn nào chứa "neon survivor". Mục tiêu giữ nguyên: top 1 tầng 1 trước 13/01, top 10 cho
  `neon survivor` trơn trước 16/03/2027.
- S5.3 [~]: chờ dữ liệu; brief sẽ tự liệt kê truy vấn vị trí 8–20.
- S5.4 + S1.6 (16/12): `/en/games/neon-survivor/` "URL is unknown to Google", `/vi/games/neon-survivor/`
  "Discovered – currently not indexed", neon.goriant.com đã index (crawl 14/12, trước khi có canonical). Đã
  Request indexing cả 3. Sitemap `sitemap-index.xml` gửi 15/12, đọc thành công, 92 trang.
- S5.5 mốc 0 (28 ngày): 148 `game_play`; google / organic **11**, l.facebook.com 23, itch 11, newsletter 6.
  **Lỗi đo:** `accounts.google.com / referral` chiếm 81 lượt: người chơi quay lại sau khi đăng nhập Google bị tính
  là nguồn mới, làm mất nguồn thật. Sửa trong GA4: Admin → Data streams → Configure tag settings → List unwanted
  referrals → thêm `accounts.google.com` (cũng nên thêm cổng thanh toán nếu có).

---

## Thứ tự làm đề xuất

1. S0.0 đổi tên (cả 2 repo) + phần còn lại của P0 → deploy → Request indexing.
2. P1 trong repo neon-survivor.
3. P2 + S3.5.
4. P4 song song với P3 (mỗi tuần 1 bài).
5. P5 sau 4 tuần.
