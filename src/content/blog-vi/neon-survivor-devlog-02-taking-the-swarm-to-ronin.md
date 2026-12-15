---
title: "Neon Survivor Devlog #2: Đưa bầy Swarm lên Ronin 🔗"
description: "Neon Survivor trên Ronin: đăng nhập bằng ví, huy hiệu soulbound, mua trang phục bằng RON, đã chạy trên testnet Saigon. Cách hoạt động và đường lên mainnet."
date: 2026-12-14
game: "Neon Survivor"
heroImage: "../../assets/neon-survivor-cover.jpg"
tags: ["neon-survivor", "devlog", "ronin", "web3", "game-dev"]
seoTitle: "Neon Survivor Devlog #2: Đưa bầy Swarm lên Ronin"
---

## Vì sao một game trình duyệt lại lên blockchain

Neon Survivor là game sinh tồn co-op miễn phí, chơi ngay trên trình duyệt. Bạn lái một chiến cơ neon, vượt qua chiến dịch 10 Level đầy quái và Boss, chơi một mình hoặc cùng tối đa 3 người bạn.

Phá đảo Level 10 đâu có dễ. Khi bạn làm được, chiến tích đó phải thuộc về bạn, chứ không chỉ nằm như một dòng trong cơ sở dữ liệu của mình.

Nên tụi mình nối game với **[Ronin](https://roninchain.com)**, blockchain làm riêng cho game. Từ ngày 9/12/2026, toàn bộ vòng chơi đã chạy trọn vẹn trên **testnet Saigon** của Ronin.

👉 **[Chơi Neon Survivor tại neon.goriant.com](https://neon.goriant.com)** · Cách chơi & mẹo co-op: **[Neon Survivor, game bắn quái co-op online miễn phí](/vi/games/neon-survivor/)**

## 🧭 Luật chơi của tụi mình với web3

Trước khi viết dòng code blockchain đầu tiên, tụi mình đặt ra ba nguyên tắc. Đến giờ chúng vẫn quyết định mọi tính năng:

- **Web3 là tùy chọn.** Không cần ví vẫn chơi được toàn bộ game miễn phí. Không có gì bị khóa sau crypto.
- **Không pay-to-win.** Không món nào mua được giúp bạn đánh mạnh hơn, trâu hơn hay chạy nhanh hơn. Cửa hàng bán vẻ ngoài, không bán sức mạnh.
- **Server quyết định, không phải trình duyệt.** Trình duyệt có thể bị qua mặt. Mọi huy hiệu và mọi giao dịch mua đều được server kiểm tra trước khi đụng tới blockchain.

## 🔗 Vì sao chọn Ronin

- **Ronin Waypoint.** Có ví chỉ sau vài cú bấm, không phải chép seed phrase. Với một game trình duyệt nhẹ nhàng, đây là cách duy nhất để web3 dùng được.
- **Game thủ đã ở sẵn đó.** Người chơi Ronin đông ở Đông Nam Á, và Việt Nam là nhà của tụi mình.
- **Phí thấp.** Mint một huy hiệu tốn khoảng 58.000 gas, đủ rẻ để thưởng mọi thành tích lên blockchain.
- **Tài trợ gas.** Waypoint có thể trả gas cho giao dịch mua, nên người chơi chỉ cần đủ RON cho món đồ.

## 🏅 Những gì đã chạy trên testnet Saigon

### Đăng nhập bằng Ronin

Bạn đăng nhập bằng **Ronin Waypoint** hoặc tiện ích **Ronin Wallet** trên trình duyệt. Ví được liên kết với tài khoản Goriant, nên tiến trình đi theo bạn trên mọi thiết bị.

### Huy hiệu thành tích soulbound

Huy hiệu là **token ERC-1155 không chuyển nhượng, không bán được**. Nó chứng minh chính *bạn* đã làm được. Hiện có 7 huy hiệu:

| Huy hiệu | Cách nhận |
| --- | --- |
| 🩸 Chiến Công Đầu | Diệt 30 quái tích lũy |
| 🎯 Thợ Săn Trùm | Vượt qua Level 2 |
| ♾️ Điểm Kỳ Dị | Đạt tới Level 5 (mở khóa chế độ Vô Tận) |
| ⚡ Bậc Thầy Hợp Lực | Đạt 15.000 Điểm Đội trong một trận |
| 💀 Đồ Tể Cơ Giới | Diệt 300 quái tích lũy |
| 🏆 Chinh Phục Chiến Dịch | Phá đảo Level 10 của Chiến Dịch |
| 🛰️ Phi Công Khai Sinh | Liên kết ví Ronin trong mùa ra mắt |

### Cửa hàng trang phục trả bằng RON

Cửa hàng bán skin chiến cơ và một lớp phi công mới. Giá niêm yết theo USD và quy ra RON lúc mua. Vật phẩm **gắn vào tài khoản**: không NFT, không bán lại, không hộp quà ngẫu nhiên. Bạn trả tiền, bạn nhận đúng món mình chọn.

## ⚙️ Một huy hiệu đi từ trận đấu lên blockchain thế nào

1. Bạn chơi xong một trận. Game gửi kết quả về server.
2. Server kiểm tra: điểm số có hợp lý với thời gian chơi, số quái đã diệt và Level đạt được không? Trận nào trông bất khả thi thì không được gì.
3. Nếu bạn mở khóa huy hiệu, nó vào hàng đợi mint.
4. Một tiến trình nền mint các huy hiệu trong hàng đợi theo lô bằng `mintBatch`, chạy thử từng giao dịch trước để giao dịch lỗi không bao giờ được gửi đi.
5. Khoảng **35 giây** sau, huy hiệu nằm trong ví Ronin của bạn.

Các hợp đồng đều công khai trên explorer Saigon: [NeonBadges](https://saigon-explorer.roninchain.com/address/0x781a5cca987978d3c8ada8dd808c34cc81f67999) và [NeonShop](https://saigon-explorer.roninchain.com/address/0x2ff4d7980658d367a96e3ff5fe587c49adc3f969).

## 🛠️ Những gì tụi mình học được

- **Đừng viết cứng chain ID.** Khi Ronin chuyển sang Ethereum L2, chain ID của testnet Saigon đổi từ `2021` sang `202601`, trong khi vài tài liệu vẫn ghi số cũ. Giờ tụi mình đọc nó từ cấu hình và kiểm tra lại bằng `eth_chainId`.
- **Kiểm tra trên server, mint trên server.** Người chơi không phải tự gửi giao dịch để nhận huy hiệu, nên không tốn gas và không bị ví bật lên giữa trận.
- **Chạy thử giao dịch trước khi gửi.** Giả lập từng lần mint bắt được lỗi kèm lý do dễ đọc, thay vì một giao dịch thất bại và tốn gas oan.
- **Game phải vui trước đã.** Các cổng game web không cho phép ví hay link ra ngoài, nên bản build cho họ bỏ hẳn phần web3. Game phải vui được ngay cả khi không có nó.

## 🚀 Chặng đường lên mainnet

Testnet Saigon đã xong. Tiếp theo là:

1. **Review bảo mật** cả hai hợp đồng và luồng ký, công khai mã nguồn đã xác minh trên explorer.
2. **Tách ví riêng** cho quản trị, mint và ngân quỹ, dùng ví cứng hoặc multisig cho quyền quản trị.
3. **Deploy lên Ronin mainnet** và bật mint huy hiệu cho mọi người.
4. **Mở cửa hàng**, có tài trợ gas qua Waypoint và điều khoản mua hàng rõ ràng.
5. **Đón người chơi mới.** Bản chơi đơn miễn phí đã sẵn sàng cho các cổng game web như CrazyGames và Poki. Ai muốn chơi co-op, leo bảng xếp hạng và nhận huy hiệu thì ghé neon.goriant.com và đăng nhập bằng Ronin.

## 🤝 Bạn cũng đang làm trên Ronin?

Tụi mình là một studio indie tí hon. Nếu bạn ở đội Ronin, đang làm game trên Ronin hoặc muốn hợp tác, mình rất muốn nghe từ bạn: **[lucas@goriant.com](mailto:lucas@goriant.com)**.

👉 **[Chơi ngay tại neon.goriant.com](https://neon.goriant.com)**. Chạy trên trình duyệt cả máy tính lẫn điện thoại, không cần cài đặt.

Chưa đọc devlog đầu tiên? Xem **[Neon Survivor Devlog #1: Một gia đình, một AI và không một file asset nào](/vi/blog/neon-survivor-devlog-01-family-ai-zero-assets/)**, hoặc ghé **[trang game Neon Survivor](/vi/games/neon-survivor/)**.

Hẹn gặp bạn trong bầy Swarm! ⚡
