---
title: "Neon Survivor Devlog #1: Một gia đình, một AI và không một file asset nào ⚡"
description: "Neon Survivor được làm cùng Gemini mà không dùng một file hình ảnh nào. Andy thiết kế Boss, Louis nghĩ ra chiêu thức cho người chơi. Và cả kho ý tưởng sắp tới."
date: 2026-12-08
game: "Neon Survivor"
heroImage: "../../assets/neon-survivor-cover.jpg"
tags: ["neon-survivor", "devlog", "ai", "gemini", "family", "game-dev"]
seoTitle: "Neon Survivor Devlog #1: Gia đình, AI và 0 file asset"
---

## Một tựa game không có thư mục hình ảnh

Phần lớn game bắt đầu bằng một thư mục đầy sprite, hiệu ứng âm thanh, tileset và font chữ.

**Neon Survivor** thì không có gì cả. Không một file PNG. Không một sprite sheet. Không một asset nào tải về.

Mọi con tàu phát sáng, mọi con quái trong bầy Swarm, mọi tia laser, tia lửa và vụ nổ bạn thấy trên màn hình đều được **vẽ bằng code**: đường thẳng, hình tròn, đa giác, hiệu ứng glow và particle, render trực tiếp bằng Phaser 3. Phong cách neon của game cũng từ đó mà ra. Mình không chọn nó từ đầu. Đó là chuyện tự nhiên xảy ra khi cây cọ duy nhất của bạn là toán học.

Và mình không viết code một mình. Mình làm game cùng **Gemini**, AI của Google, như một người bạn đồng hành lập trình.

👉 **[Chơi Neon Survivor tại neon.goriant.com](https://neon.goriant.com)** · Cách chơi & mẹo co-op: **[Neon Survivor, game bắn quái co-op online miễn phí](/vi/games/neon-survivor/)**

## 🤖 Làm game cùng AI

Quy trình đơn giản và có chút "phép thuật":

1. Mình mô tả bằng lời thường: *"quái phải lượn vòng quanh người chơi rồi mới lao vào"*, *"tia laser giữa hai người chơi phải cắt đứt mọi thứ nó chạm vào"*.
2. Gemini viết code.
3. Mình chạy thử, chơi thử, phá thử, rồi quay lại với *"nhanh quá"*, *"glow sáng quá trên điện thoại"*, *"sao quái đi xuyên qua nhau vậy?"*
4. Lặp lại. Rất, rất nhiều lần.

AI nhanh lắm. Nhanh tới mức vô lý. Thứ mà trước đây mình phải mất nguyên cuối tuần, giờ vài phút là có. Nhưng AI không biết cái gì là **vui**. Nó không cảm được cú lướt chậm hơn một chút xíu, hay trận Boss bị kéo dài thêm mười giây thừa. Phần đó vẫn là việc của con người.

Thế là vai trò của mình thay đổi. Mình gõ code ít hơn, và làm **game designer, người chơi thử và người biên tập** nhiều hơn. Thật lòng mà nói, đó mới là phần vui nhất.

## 🏠 Đội dev thật sự: Louis và Andy

Bí mật đây: những ý tưởng hay nhất trong Neon Survivor không đến từ mình, cũng không đến từ AI.

Chúng đến từ hai đứa con của mình, **Louis** và **Andy**.

### 👹 Andy, Trưởng phòng Thiết kế Boss

Andy phụ trách **Boss**. Mỗi lần có bản mới, Andy chơi thử xong là bắt đầu: *"Nếu có một con Boss mà..."*

Và ý tưởng cứ thế tuôn ra không ngừng. Boss tách ra thành nhiều Boss nhỏ. Boss trốn trong bầy Swarm. Boss to tới mức màn hình chứa không nổi. Mình ghi lại, mô tả cho Gemini, rồi cả nhà cùng thử biến nó thành thật. Có con chạy ngon ngay lần đầu. Có con biến thành một mớ hỗn loạn "lỗi một cách huy hoàng" mà cả nhà quyết định giữ lại vì quá buồn cười.

### ⚡ Louis, Trưởng phòng Thiết kế Chiêu thức

Louis phụ trách **chiêu thức của người chơi**. Nếu Andy làm quái đáng sợ hơn, thì Louis đảm bảo bạn vẫn có cửa sống.

Louis nghĩ về **cảm giác** của chiêu thức: vụ nổ phải to cỡ nào, tia sét phải nhảy từ con quái này sang con khác ra sao, combo nào nhìn trên màn hình sẽ ngầu nhất. Rất nhiều chiêu bạn mở khoá được trong game bắt đầu từ một câu của Louis: *"nếu mà có... thì đỉnh luôn"*.

### Vì sao cách này hiệu quả

Trẻ con là những game designer hoàn hảo. Chúng không lo chuyện "cái này khó làm về mặt kỹ thuật". Chúng chỉ đòi thứ gì **ngầu nhất**. Và khi có một AI biến ý tưởng thành code trong vài phút, "ngầu nhất" bỗng nằm trong tầm tay.

Có một cảm giác rất đặc biệt khi nhìn con mình chơi game, chỉ vào màn hình và nói *"con Boss đó con nghĩ ra đó"* hay *"chiêu này là ý của con"*. Chỉ riêng khoảnh khắc đó thôi đã đáng giá mọi đêm thức khuya.

## 🛠️ Những điều học được

- **Mô tả cảm giác, không chỉ mô tả tính năng.** "Quái lao về phía người chơi" cho ra thứ nhàm chán. "Quái phải giống như một cơn sóng đổ ập vào bạn" cho ra thứ hay hơn nhiều.
- **Từng bước nhỏ tốt hơn một prompt khổng lồ.** Nhờ AI làm từng cơ chế một rồi test ngay hiệu quả hơn hẳn việc đòi cả game một lúc.
- **Cho người thật chơi thử.** Louis và Andy tìm ra bug trong năm phút mà mình bỏ sót mấy ngày. Trẻ con bấm mọi nút.
- **Không có asset là một siêu năng lực.** Không có file hình, chỉ một dòng code là đổi được cả ngoại hình con quái. Muốn to hơn, đỏ hơn, gai góc hơn? Xong.
- **AI cũng sai.** Có khi sai rất tự tin. Bạn vẫn phải đọc, test và hiểu những gì nó làm ra.

## 💡 Kho ý tưởng đang ấp ủ

Sổ ý tưởng đã đầy tràn. Có cái sẽ vào game, có cái không, và có cái chắc sẽ biến thành thứ gì đó hoàn toàn khác. Đây là những gì đang nằm trên bảng trắng:

### 👹 Ý tưởng Boss (phòng của Andy)

- **Hive Mother (Mẹ Tổ)**: liên tục đẻ ra bầy quái con. Diệt nhanh không thì bị chôn vùi.
- **Mirror Core (Lõi Gương)**: sao chép chiêu của bạn rồi bắn ngược lại.
- **The Splitter (Kẻ Phân Tách)**: mỗi đòn đánh trúng tách nó thành hai bản nhỏ hơn, nhanh hơn.
- **Black Hole Titan (Titan Hố Đen)**: hút mọi thứ vào tâm, kể cả quái, nên bạn vừa phải đánh Boss vừa phải chống lại lực hút.
- **Glitch King (Vua Lỗi)**: dịch chuyển, chớp nháy và để lại các bản sao giả. Chỉ có một con là thật.
- **Laser Serpent (Rắn Ánh Sáng)**: con rắn khổng lồ bằng ánh sáng cuộn quanh đấu trường, thu hẹp dần chỗ đứng an toàn của bạn.

### ⚡ Ý tưởng chiêu thức (phòng của Louis)

- **Chain Storm (Bão Sét Dây Chuyền)**: tia sét nảy giữa các con quái, mỗi lần nảy lại mạnh hơn.
- **Neon Shield Dash (Lướt Khiên Neon)**: cú lướt để lại một vệt neon cháy rực phía sau.
- **Time Freeze Pulse (Xung Đóng Băng Thời Gian)**: đóng băng toàn màn hình hai giây. Cứu mạng khi bị vây.
- **Orbital Drones (Drone Hộ Vệ)**: mấy chiếc drone nhỏ bay quanh bạn, bắn mọi thứ dám lại gần.
- **Tether Overload (Quá Tải Laser)**: trong Co-op, sạc đầy Laser Tether cho tới khi nó nổ tung khắp màn hình.
- **Nova Burst (Bùng Nổ Nova)**: chiêu cuối khi máu thấp, quét sạch mọi thứ xung quanh.

### 🎮 Ý tưởng cho game

- **Thử thách hằng ngày**: cùng một màn cho mọi người, mỗi ngày một lượt, có bảng xếp hạng toàn cầu.
- **Bản đồ mới**: thành phố neon, trạm vũ trụ sâu thẳm, thế giới số bị nhiễm lỗi.
- **Tàu mở khoá** với chiêu khởi đầu riêng.
- **Co-op 4 người**, tia laser nối tất cả thành một tấm lưới.
- **Chế độ Boss Rush** cho ai chỉ thích đánh Boss.
- **Góc của các nhà thiết kế nhí**: nơi ý tưởng của Louis và Andy được ghi tên trong game.

Bạn có ý tưởng hay? Kể cho tụi mình nghe nhé. Nếu đủ ngầu, Andy và Louis có thể sẽ "duyệt". 😄

## ❤️ Cảm ơn bạn

Làm Neon Survivor cùng AI và cùng các con là một trong những dự án vui nhất mình từng làm. Nó không chỉ là một tựa game. Đó là những buổi tối cả nhà quây quần bên máy tính, những cuộc cãi nhau xem Boss có "quá bá" không, và rất nhiều tiếng cười vì bug.

Mình thật sự hy vọng game sẽ được nhiều người chơi và đón nhận, và mọi người cũng thấy vui như cả nhà mình đã vui khi làm ra nó.

👉 **[Chơi ngay tại neon.goriant.com](https://neon.goriant.com)**. Chạy trên trình duyệt, cả máy tính lẫn điện thoại, không cần cài đặt.

Muốn biết thêm về game? Đọc bài **[Bạn trụ được bao lâu giữa bầy Swarm?](/vi/blog/neon-survivor-ban-tru-duoc-bao-lau/)** hoặc ghé **[trang Neon Survivor](/vi/games/neon-survivor/)**.

Và theo dõi **[fanpage Goriant Gaming](https://www.facebook.com/goriantgaming)** để đón các devlog tiếp theo, Boss mới và chiêu thức mới. Để lại bình luận thời gian sống sót tốt nhất của bạn, hoặc ý tưởng Boss điên rồ nhất cho Andy nhé. ⚡

Hẹn gặp bạn giữa bầy Swarm!
