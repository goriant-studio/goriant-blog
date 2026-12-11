# Goriant Blog — Đề xuất tính năng mới

Nguồn: review `goriant-blog/` ngày 2026-12-10.

Kiếm tiền, cộng đồng, bán cho dev đã có kế hoạch riêng trong `MONETIZATION_TASKS.md` (Phase 0–5). File này chỉ lo
**trải nghiệm đọc blog, nội dung và công cụ viết bài** — phần còn thiếu nhiều nhất hiện nay.

## Hiện trạng

Đã có: Astro 5 + MDX + Tailwind 4, song ngữ EN/VI (hreflang, `canonicalTo`), RSS, sitemap có lastmod, JSON-LD
`BlogPosting`, trang tag, sidebar "devlog cùng game", bình luận (server riêng), nút Follow, Support box, AdSlot,
ProductBox, Facebook/Discord auto-post, email devlog + bản tin tháng.

Chưa có (đã grep kiểm tra): tìm kiếm, mục lục (TOC), thời gian đọc, nút copy code, link bài trước/bài sau,
series, nút chia sẻ, ảnh OG riêng cho từng bài, lượt xem / reaction cho bài, phóng to ảnh, anchor cho heading,
nhúng game chơi được ngay trong bài, kiểm tra link hỏng / thiếu alt khi build.
Bài `sprint-hero-devlog-01` chỉ có bản VI.

---

## P1 + P2 — đã làm (2026-12-10, nhánh `feat/blog-reading-p1-p2`)

- Thời gian đọc ở trang bài và thẻ bài; mục lục (sidebar trên màn rộng, khối thu gọn trên mobile) khi bài có ≥ 3 heading.
- Heading h2–h4 có link `#`; khối code dùng Expressive Code: nút Copy, tiêu đề file ` ```js title="main.js" `,
  đánh dấu dòng ` ```js {2,4-6} `.
- Bài trước / bài sau (ưu tiên cùng game), thanh tiến độ đọc (CSS; Firefox chưa hỗ trợ thì ẩn), click ảnh để phóng to.
- Tìm kiếm Pagefind: nút 🔍 trên header, phím `/` hoặc Ctrl+K. Index tạo sau build (`npm run build` = `astro build &&
  pagefind --site dist`), nên **không chạy trong `npm run dev`** — xem bằng `npm run build && npm run preview`.
  Index: bài listed + trang game; bỏ bài `unlisted` và bản copy `canonicalTo`.
- Series: frontmatter `series` + `seriesOrder`. Đã gắn cho Maze Escape Devlog (8 phần) và Snake 3D Devlog (2 phần).
- Bài không gắn game: sidebar gợi ý bài cùng tag. "Devlog khác" giờ chỉ hiện 6 bài mới nhất + link lưu trữ.
- `/blog/archive/` theo năm/tháng; chip "Theo game" ở `/blog/` dẫn tới trang devlog của từng game;
  phân trang 12 bài/trang (`/blog/page/2/`).

## P3 + P4 + P5 — đã làm (2026-12-10, cùng nhánh)

**Cần anh làm [OWNER]:**
- [ ] **Deploy server** (workflow server chạy `migrate`, tạo `post_views`, `post_reactions`, `email_subscribers`,
      `subscriber_devlog_emails`, `subscriber_digest_emails`). Trước khi deploy, lượt xem / reaction / đăng ký email
      trên site sẽ ẩn hoặc báo lỗi nhẹ (không vỡ trang).
- [ ] **Đăng ký email** cần `RESEND_API_KEY` + `EMAIL_FROM` trên server (như email devlog). Thiếu thì form báo
      "đang tạm tắt".
- [ ] **GA4:** đánh dấu `newsletter_signup` là key event; xem thêm `share`, `post_reaction`, `game_play` (place `post_embed`).
- [ ] **Lộ trình:** điền `src/data/roadmap.ts` cho các game đang làm (hiện để trống, có ví dụ trong comment).
- [ ] **Changelog:** thêm `version: "0.3"` vào frontmatter devlog nào ra phiên bản mới.
- [ ] Dịch 2 bài còn là bản copy: `juice-fruit-day-1` (EN) và `maze-escape-devlog-06-collision-fixed-finnaly` (VI).

**Đã code:**
- Ảnh OG 1200×630 tự sinh khi build (`/og/<lang>/<slug>.png`) cho bài không có `heroImage`, màu theo game.
- Nút chia sẻ (Facebook, X, Reddit, copy link, share sheet trên điện thoại) với `utm_source=share`.
- Bài Sprint Hero có bản EN. `scripts/check-i18n.mjs` chạy trong CI (chỉ cảnh báo). Script Facebook / Discord /
  thông báo devlog giờ bỏ qua bài có `date` cũ hơn 14 ngày (bản dịch muộn không bị đăng lại như bài mới).
- RSS có toàn bộ nội dung bài + ảnh bìa; JSON Feed tại `/<lang>/feed.json`. Breadcrumb JSON-LD trên mỗi bài.
  (Bỏ qua FAQ/HowTo: Google đã thôi hiện rich result HowTo và giới hạn FAQ, không đáng làm.)
- Server: `/api/posts/*` (lượt xem 1 lần/ngày/người, reaction 🔥🎮💡❤️ cho cả khách, bài đọc nhiều),
  `/api/subscribe` (double opt-in, honeypot, 5 lần/giờ/IP, link hủy một chạm). Người đăng ký email nhận mọi devlog
  và bản tin tháng; email trùng với tài khoản đang theo dõi "all" thì không gửi 2 lần. Test: `server/test/blog.mjs`.
- Trang bài: thanh reaction + lượt xem, form đăng ký email, "Đọc nhiều nhất" ở sidebar và trang chủ, thẻ bài hiện
  lượt xem + "✓ Đã đọc", banner "Đọc tiếp" ở `/blog/` (vị trí đọc lưu trong trình duyệt, `#resume` cuộn về chỗ cũ).
- Component MDX dùng không cần import: `<PlayableEmbed>`, `<BeforeAfter>`, `<Video>`, `<Callout>`, `<Changelog>`.
  Bài có `game` chơi được tự có khối "▶ Chơi" cuối bài (tắt bằng `embed: false`).
- `/<lang>/now/`: mỗi game đang ở đâu (devlog mới nhất + lộ trình). Trang game có thêm Lộ trình và Changelog.
- `CurrentlyBuilding.astro` không được trang nào dùng (code chết) nên không nối; trang `/now/` thay vai trò đó.

## P1 — Đọc dễ hơn (nhỏ, làm ngay, không cần server)

- [x] **B1.1 Thời gian đọc.** Tính từ `post.body` trong `src/lib/blog.ts` (~200 từ/phút EN, ~250 từ/phút VI),
      hiện cạnh ngày đăng ở trang bài và `PostCard`.
- [x] **B1.2 Mục lục (TOC).** Dùng `headings` từ `render(post)`; hiện ở sidebar `DevlogLayout` (sticky) khi bài có
      ≥ 3 heading h2/h3, highlight mục đang đọc bằng `IntersectionObserver`. Trên mobile: khối thu gọn đầu bài.
- [x] **B1.3 Anchor cho heading.** `rehype-slug` + `rehype-autolink-headings` (biểu tượng `#` khi hover) để chia sẻ
      link tới từng mục — tutorial dài rất cần.
- [x] **B1.4 Code block tốt hơn.** Nút "Copy" trên mỗi `<pre>`, hiện tên file/ngôn ngữ, đánh dấu dòng.
      Cân nhắc `astro-expressive-code` (làm cả 3 việc). Tutorial Godot/Three.js hưởng lợi nhiều nhất.
- [x] **B1.5 Bài trước / bài sau.** Cuối bài: 2 thẻ prev/next — ưu tiên cùng `game`, nếu không thì theo ngày.
- [x] **B1.6 Thanh tiến độ đọc** mảnh ở đầu trang (CSS `animation-timeline: scroll()`, không cần JS).
- [x] **B1.7 Phóng to ảnh.** Click ảnh trong bài → lightbox (dùng `<dialog>`, không thêm thư viện). Ảnh devlog
      Maze Escape đang nhỏ khó xem.

## P2 — Tìm và khám phá nội dung

- [x] **B2.1 Tìm kiếm toàn site.** `pagefind` chạy sau `astro build` (index tĩnh, hợp GitHub Pages, tách theo
      `lang`). Ô tìm kiếm ở Header + phím tắt `/`. Index cả trang game.
- [x] **B2.2 Series.** Thêm `series: string` + `seriesOrder: number` vào schema `content.config.ts`. Hộp
      "Phần 3/8 của series Maze Escape" có danh sách các phần. Khác `game`: một series có thể là tutorial nhiều phần.
- [x] **B2.3 Bài liên quan theo tag.** Khi bài không gắn `game`, gợi ý 3 bài có nhiều tag trùng nhất thay vì chỉ
      "Devlog khác" theo ngày.
- [x] **B2.4 Trang lưu trữ** `/vi/blog/archive/` nhóm theo năm/tháng + bộ lọc tag/game ngay trên `/blog/`
      (lọc phía client, không cần trang mới cho mỗi tổ hợp).
- [x] **B2.5 Phân trang** `/blog/page/2/` khi số bài > 20 (hiện 21 bài, sắp chạm ngưỡng nếu giữ nhịp 1 bài/tuần).

## P3 — Chia sẻ và SEO

- [x] **B3.1 Ảnh OG tự sinh cho từng bài.** Endpoint `src/pages/og/[lang]/[slug].png.ts` dùng `satori` +
      `@resvg/resvg-js`: tiêu đề + tên game + logo trên nền màu của game (lấy từ `src/data/games.ts`). Dùng khi
      bài không có `heroImage` — Facebook/Discord auto-post sẽ đẹp hơn ngay.
- [x] **B3.2 Nút chia sẻ.** Facebook, X, Reddit, copy link; trên mobile dùng `navigator.share`. Thêm
      `utm_source=share` để đo trong GA4 (event `share`).
- [x] **B3.3 Dịch bài còn thiếu.** `sprint-hero-devlog-01` chưa có bản EN. Thêm script `scripts/check-i18n.mjs`
      liệt kê slug lệch giữa `blog-vi` và `blog-en`, chạy trong CI (chỉ cảnh báo, không fail).
- [x] **B3.4 RSS đầy đủ.** Đưa toàn bộ nội dung (đã render HTML) vào `content:encoded`, thêm ảnh bìa; thêm
      JSON Feed. Người đọc qua Feedly/Inoreader đọc được cả bài.
- [x] **B3.5 Breadcrumb JSON-LD** (Trang chủ › Blog › Bài) và `FAQPage`/`HowTo` cho tutorial nếu phù hợp.

## P4 — Tương tác (dùng server `api.goriant.com` sẵn có)

- [x] **B4.1 Lượt xem bài.** `POST /api/posts/:slug/view` (đếm 1 lần/ngày/IP-hash), hiện ở `PostCard` và dùng
      cho mục "Đọc nhiều nhất" ở sidebar + trang chủ.
- [x] **B4.2 Reaction cho bài** (🔥 🎮 💡 ❤️). Tái dùng cơ chế like của game (`GameSocial.astro`); khách chưa
      đăng nhập cũng bấm được (giới hạn theo IP-hash), đăng nhập thì lưu vào hồ sơ.
- [x] **B4.3 Đăng ký nhận bài không cần tài khoản.** Ô email cuối bài → double opt-in qua Resend
      (`server/src/notify.js` đã có). Hiện chỉ người có tài khoản mới follow được — đây là chỗ rơi người đọc mới.
- [x] **B4.4 Đánh dấu "đã đọc" / đọc tiếp.** `localStorage`: chấm "đã đọc" trên `PostCard`, nút "Đọc tiếp bài dở"
      ở trang blog (lưu vị trí cuộn).

## P5 — Nội dung giàu hơn (thế mạnh riêng của một blog game dev)

- [x] **B5.1 Nhúng game vào bài.** Component MDX `<PlayableEmbed game="snake3d" />`: ảnh tĩnh + nút "Chơi ngay"
      → nạp iframe khi click (không tải game khi chưa cần, giữ tốc độ trang). Devlog đọc xong chơi được luôn.
- [x] **B5.2 Component MDX cho devlog:** `<BeforeAfter>` (kéo so sánh 2 ảnh), `<Video>` (mp4/webm tự phát
      không tiếng, thay GIF nặng), `<Callout type="tip|warn">`, `<Changelog version="0.3">`.
- [x] **B5.3 Trang "Now / Roadmap"** cho từng game: đang làm gì, sắp ra gì — lấy từ frontmatter devlog mới nhất
      hoặc file `src/data/roadmap.ts`. Nối với `CurrentlyBuilding.astro` đang có.
- [x] **B5.4 Changelog tự động** trên trang game: gom các devlog cùng `game` có trường `version` thành timeline.

## P6 — Công cụ viết bài và chất lượng

- [x] **B6.1 Kiểm tra khi build** (`scripts/lint-content.mjs`, chạy trong CI): link nội bộ hỏng, ảnh thiếu `alt`,
      `description` thiếu hoặc > 160 ký tự, `seoTitle` > 55 ký tự, ảnh > 500 KB chưa nén.
- [ ] **B6.2 Ảnh trong markdown qua `astro:assets`.** Đảm bảo ảnh bài đều nằm trong `src/assets/` để có WebP/AVIF +
      `srcset` tự động; script chuyển ảnh `public/images` cũ.
- [ ] **B6.3 Lên lịch đăng.** Bài có `date` ở tương lai không build ra; GitHub Action cron hằng ngày chạy rebuild
      → viết sẵn nhiều bài, tự lên đúng ngày (giữ nhịp đăng mà T3.2 đang theo dõi).
- [ ] **B6.4 Xem trước bản nháp.** Build preview `draft: true` lên một URL riêng (noindex) để đọc lại trên điện thoại
      trước khi đăng.
- [ ] **B6.5 Lighthouse CI** trên trang chủ, 1 bài, 1 trang game — chặn tụt hiệu năng khi thêm ads/script.

## P7 — Để sau

- [ ] **B7.1 PWA nhẹ:** manifest + service worker cache bài đã đọc để đọc offline.
- [ ] **B7.2 Chế độ sáng** (site hiện chỉ có nền tối) theo `prefers-color-scheme` + nút chuyển.
- [ ] **B7.3 Bình luận theo đoạn** (highlight một câu → bình luận), dựa trên `Comments.astro`.

---

## Thứ tự đề xuất

1. **Tuần 1:** B1.1 → B1.5 (nhỏ, thấy ngay), B3.3 (dịch bài thiếu).
2. **Tuần 2:** B2.1 tìm kiếm, B3.1 ảnh OG, B3.2 chia sẻ — tăng traffic từ mạng xã hội và người quay lại.
3. **Tuần 3:** B4.3 đăng ký email không cần tài khoản, B4.1 lượt xem — đo được bài nào hút người đọc.
4. **Tuần 4:** B5.1 nhúng game vào bài, B2.2 series — khác biệt so với blog thường.
5. Sau đó: P6 khi số bài tăng, P7 khi có thời gian.

Nguyên tắc: không thêm thư viện JS nặng vào trang bài (giữ trang tĩnh, nhanh); mỗi tính năng có bản EN + VI.
