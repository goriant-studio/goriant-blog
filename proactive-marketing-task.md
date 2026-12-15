# Goriant — Proactive Marketing (Growth Engine)

Nguồn: tư vấn ngày 2026-12-11, dựa trên sơ đồ "Goriant Growth Engine" (7 tầng) và review `goriant-blog/`.

**Cập nhật 2026-12-11:** bỏ Phase D (AI agent). Hiện tại chỉ làm bằng code: mọi "đề xuất" là luật cố định trong
brief, không gọi LLM. Tầng 5 (giữ chân người chơi) đã làm xong ở PR #33–#36, xem mục "Đã làm" bên dưới.

Kiếm tiền đã có kế hoạch riêng trong `MONETIZATION_TASKS.md`, trải nghiệm đọc blog nằm trong `task.md`. File này chỉ lo
**kéo người mới vào và giữ nhịp tăng trưởng**: dữ liệu thị trường → SEO → nội dung → phân phối → chuyển đổi →
đo lường → agent đề xuất. Đây là một vòng lặp chạy liên tục, không phải workflow chạy một lần.

## Hiện trạng (đối chiếu với sơ đồ)

| Tầng | Đã có | Còn thiếu |
|---|---|---|
| 1. Market Intelligence | — | Keyword, xu hướng, đối thủ. Nguồn rẻ và đúng nhất: truy vấn thật trong Search Console |
| 2. SEO Engine | Sitemap có lastmod, JSON-LD `BlogPosting`, RSS, hreflang, ảnh OG riêng, Pagefind | Lint nội dung khi build (B6.1 trong `task.md`), theo dõi thứ hạng |
| 3. Content Engine | Frontmatter `series`/`game`/`version`, `scripts/new-devlog.mjs`, `scripts/check-i18n.mjs` | Lịch đăng (B6.3), hàng đợi ý tưởng. **Không có bài từ 2026-03-16 đến 2026-11-07** |
| 4. Distribution | Facebook, Discord và email devlog đăng tự động (`scripts/publish-posts.mjs`, cả bài lên lịch), BXH tuần tự đăng (`scripts/post-weekly-board.mjs`), UTM trên mọi link tự sinh | YouTube, Reddit, gói nháp cho từng kênh, quy ước UTM trong README |
| 5. Conversion | **Xong** — xem "Đã làm"; funnel bài → game → tài khoản (M1.5) | — |
| 6. Analytics | `server/src/traffic.js`, GA4 `G-NKK2J5VMHS`, `/admin/marketing` (lift so với holdout), bảng `events`, brief hằng ngày (`/api/admin/brief`) | Search Console, GA4 Data API trong brief |
| 7. Proactive AI Agent | — | **Gác lại**, không làm |

## Đã làm (tầng 5, PR #33–#36)

- **Campaign** (`server/src/marketing.js`, worker 5 phút): `overtaken`, `season_ending`, `neon_shop_launch`
  (bật bằng `NEON_SHOP_LIVE=1`), `devlog_played`, `supporter_expiring`, `winback` (14–21 ngày), `winback_final` (30–37 ngày).
- **Kênh:** thông báo trong trang, email, Web Push (VAPID đã cài trên star, `/sw.js`).
- **Rào chắn:** holdout 10%, tối đa 1 tin / 20 giờ, 2 email nhắc / tuần, giờ yên lặng 22–08, chỉ email khi `email_ok`,
  tắt được ở trang hồ sơ và link hủy trong email.
- **Nudge trên trang:** `signup_save`, `follow_game`, `support_ask` (chỉ hiện khi đã cấu hình Ko-fi/VietQR/MoMo).
- **Đo:** bảng `events`, `user_traits`, `outreach_log`; `/admin/marketing` báo sent/holdout/lift theo campaign.
- **BXH tuần:** 9h sáng thứ Hai tự đăng top 3 lên Discord + Facebook (anh đã chọn tự đăng, không qua duyệt).

## Nguyên tắc

- **Code đề xuất, người quyết định bài viết và kênh mới.** Bài blog, post Reddit/YouTube, gói phân phối đều do người
  đăng. Được phép tự động: thông báo cá nhân có rào chắn (campaign tầng 5), BXH tuần, brief hằng ngày.
- **Không tự động post Reddit.** Các subreddit có luật chống tự quảng bá, tài khoản rất dễ bị khóa.
- **Không đăng nội dung AI viết hàng loạt.** Mỗi bản nháp phải dựa trên dữ liệu thật của game/devlog; người sửa trước khi đăng.
- **Chỉ gửi số liệu tổng hợp cho LLM**, không gửi email, user id, tên người chơi.
- **Không đụng vào nhóm holdout** của `marketing.js` — gửi thêm thông báo cho nhóm này làm hỏng phép đo lift.
- **Song ngữ:** mỗi việc nội dung có bản EN + VI.
- **Mọi link phân phối có UTM** (`utm_source`, `utm_medium`, `utm_campaign`) để `traffic.js` đo được từng kênh.

## Việc chỉ anh làm được [OWNER]

- [x] **Search Console:** xác minh goriant.com, submit `https://goriant.com/sitemap-index.xml` (trùng việc trong
      `MONETIZATION_TASKS.md`). Tạo service account, cấp quyền đọc property.
      (2026-12-15: đã xác minh `sc-domain:goriant.com`, bật Search Console API, service account đọc được. Giao diện
      SC báo "email not found" với service account mới, nên thêm qua Site Verification API `webResource.update`
      (service account thành **owner**), rồi service account tự gọi `sites.add`. Sitemap đã submit qua API ngày 2026-12-15.)
- [x] **GA4 Data API:** cấp quyền Viewer cho cùng service account trên property GA4. (2026-12-15: service account
      `goriant-brief@goriant-452602.iam.gserviceaccount.com`, GA4 property ID `491233743`. Giao diện GA4 từ chối
      service account mới ("doesn't match a Google Account", lỗi UI của Google), nên cấp qua Admin API
      `properties.accessBindings.create` trên API Explorer. Search Console có thể gặp lỗi tương tự.)
- [x] **Secrets:** thêm credential service account (JSON) vào GitHub Actions secrets và/hoặc server env.
      (2026-12-15: secret `GOOGLE_SERVICE_ACCOUNT_JSON` + variable `GA4_PROPERTY_ID=491233743`; dry-run brief xanh.)
- [ ] **Brief:** tạo Discord channel **riêng tư** + webhook → secret `DISCORD_BRIEF_WEBHOOK`; tạo chuỗi ngẫu nhiên dài
      → `BRIEF_TOKEN` trong `/etc/goriant-api.env` trên star **và** secret `BRIEF_TOKEN` cùng giá trị.
- [ ] **YouTube channel** + **tài khoản Reddit** cá nhân (đăng tay, theo luật từng subreddit).
- [ ] **Nhịp đăng:** cam kết tối thiểu 2 bài/tháng (EN + VI).

---

## Phase A — Đo lường (tuần 1–2)

Mục tiêu: mỗi sáng có một bản brief nói rõ traffic đến từ đâu, bài nào hút người, truy vấn nào đang mất click.

- [x] **M1.1 Brief hằng ngày** `scripts/marketing-brief.mjs` + `GET /api/admin/brief` (token `BRIEF_TOKEN`): số liệu tổng hợp + frontmatter bài
      trong `src/content/blog-{en,vi}/`. Xuất Markdown: visit 1/7/28 ngày so với kỳ trước, top nguồn, top landing page,
      bài mới nhất và số ngày từ bài cuối. Chạy được khi chưa có Search Console.
- [x] **M1.2 Cron** `.github/workflows/marketing-brief.yml`: 07:00 giờ VN, chạy M1.1, gửi brief qua Discord webhook
      hoặc email. Lỗi API thì gửi brief rút gọn, không fail im lặng.
- [x] **M1.3 Search Console API** trong brief (`scripts/google-data.mjs`, chờ OWNER cấp service account): top truy vấn, impression, CTR, vị trí trung bình theo trang.
      Đánh dấu **"CTR thấp"**: impression ≥ 100, vị trí ≤ 15, CTR < 2% → ứng viên sửa title/description.
- [x] **M1.4 GA4 Data API** trong brief (cùng service account + biến `GA4_PROPERTY_ID`; thêm `newsletter_signup`, `template_click`): `game_play`, `sign_up`, `support_click`, `outbound_portal` theo landing page.
- [x] **M1.5 Funnel blog → game** (event `play.from_post` / `signup.from_post`, mục "Bài → lượt chơi / đăng ký" trong brief): ghi `source_post` (slug bài) khi người dùng bấm "Chơi" từ bài/`PlayableEmbed`,
      để brief tính được "bài nào sinh ra lượt chơi / đăng ký".
- [x] **M1.6 Lint nội dung trong CI** (`scripts/lint-content.mjs`: lỗi = link/ảnh hỏng, thiếu alt; cảnh báo = độ dài SEO, ảnh `public/` > 500 KB) (B6.1 của `task.md`): link nội bộ hỏng, ảnh thiếu `alt`, `description` thiếu
      hoặc > 160 ký tự, `seoTitle` > 55 ký tự, ảnh > 500 KB.
- [x] **M1.7 Quy ước UTM** ghi trong README (mục "UTM conventions"). Code đã gắn UTM ở Facebook, Discord, newsletter, digest, reminder,
      nudge, share, weekly_board — chỉ còn viết bảng quy ước.

**Xong khi:** brief đến đúng giờ 7 ngày liên tiếp, có số liệu Search Console, và trả lời được "kênh nào đem lại lượt chơi".

## Phase B — Content Engine (tuần 3–5)

Mục tiêu: không bao giờ có khoảng trống 7 tháng nữa; ý tưởng bài đến từ dữ liệu.

- [x] **M2.1 Lên lịch đăng** (B6.3 của `task.md`): bài có `date` tương lai không build; cron rebuild hằng ngày
      07:05; `publish-posts.mjs` đăng Facebook/Discord/email đúng ngày bài lên, mỗi bài một lần; lint chặn link tới bài
      lên lịch sau.
- [x] **M2.2 Cảnh báo nhịp đăng** trong brief: > 14 ngày chưa có bài → nhắc; > 30 ngày → nhắc mạnh; bài thiếu bản
      EN/VI. (Gợi ý đề tài lấy từ hàng đợi ý tưởng M2.3.)
- [x] **M2.3 Hàng đợi ý tưởng** `src/data/content-ideas.ts` (chọn file, không làm bảng trên server): mỗi ý tưởng có nguồn
      (truy vấn Search Console / devlog / roadmap), game liên quan, ngôn ngữ, trạng thái `idea → draft → scheduled → published`.
- [x] **M2.4 Gợi ý từ truy vấn:** truy vấn có impression nhưng chưa có bài phù hợp → thêm vào hàng đợi.
      (Brief liệt kê; thêm bằng `node scripts/ideas.mjs add-search "<truy vấn>"`.)
- [x] **M2.5 Làm mới bài cũ:** bài > 6 tháng có traffic giảm hoặc CTR thấp → đề xuất cập nhật, thêm link nội bộ tới
      game và bài mới. (Traffic lấy từ `site_visits`; phần CTR chạy khi có service account Google.)
- [x] **M2.6 Kiểm tra liên kết nội bộ:** bài mới thiếu link tới trang game / bài cùng series → cảnh báo trong lint.

**Xong khi:** lịch có ít nhất 4 tuần bài lên sẵn, hàng đợi có ≥ 10 ý tưởng có nguồn dữ liệu.

## Phase C — Distribution (tuần 5–8)

Mục tiêu: mỗi devlog đi tới nhiều kênh mà không tốn thêm nhiều công.

- [x] **M3.1 Gói phân phối** `scripts/distribution-pack.mjs <slug>`: từ frontmatter + template (không AI) sinh bản nháp cho Facebook, Discord,
      X/Threads, Reddit (title + body đúng giọng subreddit), YouTube (tiêu đề, mô tả, dàn ý Shorts 30–60s).
      Tất cả có UTM riêng. Chỉ xuất file, không đăng. X đăng tay (2026-12-14: đã thử tự đăng qua X API rồi gỡ, vì API
      tính $0.20 mỗi bài có link; đăng tay qua web/app thì không mất phí).
- [x] **M3.2 Danh sách subreddit** `src/data/channels.ts`: tên, luật tự quảng bá, ngày được phép post, lần post gần nhất.
      Brief nhắc khi đến lượt, không tự đăng. (Tóm tắt luật chưa đối chiếu với Reddit: Reddit chặn đọc tự động;
      OWNER đọc trang luật trước lần đăng đầu.)
- [ ] **M3.3 YouTube:** quy trình quay clip gameplay từ bản build → Shorts; link mô tả về bài/game có UTM.
- [ ] **M3.4 Portal / itch.io devlog:** khi có trang itch.io (Phase 2 `MONETIZATION_TASKS.md`), gói phân phối sinh luôn
      bản devlog itch.io.
- [x] **M3.5 Báo cáo theo kênh** trong brief: người vào và người chơi game theo nguồn, 28 ngày (đăng ký theo nguồn
      chưa có vì tài khoản không gắn visitor).

**Xong khi:** mỗi bài mới có gói phân phối trong ≤ 1 phút, brief cho thấy kênh nào hiệu quả nhất.

## Phase D — Proactive AI Agent: GÁC LẠI

Không làm trong giai đoạn này. Phần thay thế bằng code:
- "Đề xuất" = cảnh báo theo luật cố định trong brief (nhịp đăng, traffic giảm, kênh không ra lượt chơi, campaign lỗi;
  sau này thêm "CTR thấp" của M1.3 và bài cũ traffic giảm của M2.5).
- "Đo tác động" = `/admin/marketing` (lift so với holdout) và số liệu trước/sau trong brief.

---

## KPI theo dõi

| Chỉ số | Nguồn | Mục tiêu 3 tháng đầu |
|---|---|---|
| Visit organic / tháng | `traffic.js`, Search Console | Tăng đều qua từng tháng |
| CTR trung bình Search Console | Search Console | Tăng sau các đợt sửa title/description |
| Lượt chơi sinh từ bài blog | GA4 + M1.5 | Đo được, có baseline |
| Đăng ký email / tài khoản | GA4 `sign_up`, `email_subscribers` | Đo được theo bài và kênh |
| Nhịp đăng | Frontmatter | ≥ 2 bài/tháng, không khoảng trống > 30 ngày |

## Thứ tự đề xuất

1. ~~M1.1, M1.2, M2.2, M3.5 — brief hằng ngày~~ (xong). OWNER: webhook + `BRIEF_TOKEN`.
2. ~~M1.5 funnel `source_post`~~ (xong).
3. ~~M1.6 lint nội dung, M1.7 quy ước UTM~~ (xong).
4. M2.1 lên lịch đăng bài.
5. M3.1 gói phân phối bằng template.
6. ~~M1.3, M1.4~~ (code xong) — chỉ chờ OWNER: service account, `GOOGLE_SERVICE_ACCOUNT_JSON`, `GA4_PROPERTY_ID`.
7. Còn lại của Phase B, C. Phase D gác lại.
