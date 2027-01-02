# Kế hoạch app Windows quản lý nhiều tài khoản

Cập nhật: 2026-12-18 · Chủ dự án: Trọng Trần
Bản gốc (Claude Doc): https://claude.ai/artifact/8uWBJUPGTJQqiXeTwx1MC5 — file này là bản sao đầy đủ để không phụ thuộc tài khoản Claude.

## 1. Mục tiêu và phạm vi

Một app desktop Windows có trình duyệt nhúng, nơi mỗi tài khoản là một "hồ sơ" riêng với cookie, bộ nhớ và phiên đăng nhập tách biệt hoàn toàn. Nhờ vậy có thể mở 100 tài khoản Facebook và 100 tài khoản Muse (và sau này dễ dàng thêm các loại tài khoản khác) cùng lúc trong các tab, dùng y như trên trình duyệt mà các tài khoản không đăng xuất hay đè lên nhau.

- **Quy mô:** nhiều loại tài khoản (Facebook, Muse.ai, Gmail…), tổng dưới 1000 tài khoản; 20–40 tài khoản chạy cùng lúc để nhận tin nhắn, phần còn lại chỉ mở khi bấm vào.
- **Máy dùng:** Windows 11, RAM 8–16 GB; dùng được trên nhiều máy Windows với dữ liệu đồng bộ.
- **Giao diện:** tiếng Việt và tiếng Anh, đổi trong Cài đặt.
- **Trong phạm vi:** tổ chức tài khoản theo loại, đăng nhập một lần rồi giữ phiên, mở nhiều tài khoản song song, lưu ghi chú và mật khẩu đã mã hóa, đồng bộ giữa các máy.
- **Ngoài phạm vi:** giả mạo dấu vân tay trình duyệt, xoay IP, tự động thao tác hàng loạt (bot) để lách cơ chế phát hiện của nền tảng.

## 2. Tính năng chính

| Nhóm | Tính năng | Bản đầu tiên |
|---|---|---|
| Tổ chức | Thanh bên trái: cây Loại tài khoản → trình duyệt riêng đang mở (2026-12-23, `docs/plans/trinh-duyet-rieng.md`), một trình duyệt chứa được nhiều tài khoản (2026-12-29, `docs/plans/moi-tai-khoan-mot-tab.md`) và đặt tên được (`docs/plans/tab-moi-google.md`); mọi tài khoản ở màn Quản lý tài khoản; thêm, sửa, xóa (vào Thùng rác, khôi phục được), đổi tên, kéo thả sắp xếp | Có |
| Tổ chức | Chọn nhiều tài khoản (ô tick, Ctrl/Shift + bấm, "Chọn tất cả" theo loại hoặc kết quả tìm) để xóa hàng loạt; trong Thùng rác chọn nhiều để khôi phục hoặc xóa vĩnh viễn | Có |
| Tổ chức | Mỗi loại có trang chủ mặc định (vd facebook.com, muse.ai), biểu tượng, màu riêng; thêm loại mới chỉ cần nhập tên và địa chỉ | Có |
| Tổ chức | Mỗi tài khoản có ID số tự nhiên app tự cấp, tăng dần, không bao giờ cấp lại; tên hiển thị không bắt buộc; tên hiện dạng `ID (tên hiển thị) - tên đăng nhập` (bỏ phần trống) | Có |
| Tổ chức | Tìm kiếm tức thì theo ID, tên, nhãn, ghi chú; danh sách phân trang mượt với 1000 tài khoản | Có |
| Tổ chức | Màn Quản lý tài khoản (nút ở cột tính năng bên trái): bảng theo loại, chọn cột, lọc, sắp xếp, sửa/xóa hàng loạt (2026-12-20, phần 1); chọn hàng như file trong Windows, chuột phải mở menu (chia nhóm, mục ít dùng ở "Hiện thêm lựa chọn" từ 2026-12-25), sửa ngay trong ô, không còn cột Thao tác và cột ô chọn (2026-12-22, cả màn Quản lý proxy); cột Cookie + copy 2 dạng (phần 2); proxy riêng từng tài khoản: màn Quản lý proxy, cột và bộ lọc Proxy (0.34.0, `docs/plans/proxy-dot-1.md`). Sau: số liệu Muse | Có |
| Duyệt web | Mở tài khoản thành một tab; mỗi tab là trình duyệt Chromium đầy đủ (Electron) | Có |
| Duyệt web | Cách ly hoàn toàn: cookie, localStorage, cache, lịch sử riêng từng tài khoản | Có |
| Duyệt web | Phiên đăng nhập được giữ sau khi tắt app | Có |
| Duyệt web | Thanh địa chỉ, lùi, tiến, tải lại, tải file, popup trong cùng hồ sơ. File tải tự lưu vào `Downloads\Tabby\` tên `ID_tên gốc`, một danh sách tải chung cho mọi tab (2026-12-19) | Có |
| Tiện ích | Nút Tiện ích ở cột trái; tiện ích đầu tiên là Tải video từ link (YouTube, Facebook, TikTok…), MP4 480p đến 4K hoặc MP3, AI tải được qua MCP (2027-01-02, `docs/plans/tien-ich-tai-video.md`) | Có |
| Song song | Mở nhiều tab, chế độ lưới xem 4–9 tài khoản trên một màn hình (lưới hoãn 2026-12-19, xem xét sau) | Có |
| Song song | Ghim 20–40 tài khoản "luôn chạy"; số tin chưa đọc cạnh tên tài khoản và thông báo Windows (số tin và thông báo hoãn 2026-12-19, xem xét sau) | Có |
| Song song | Tab tự "ngủ" sau X phút không dùng (mặc định 20 phút, tối đa 3 tháng, có thể riêng từng tài khoản), đánh thức khi bấm | Có |
| Thông tin | Lưu tên đăng nhập, mật khẩu (mã hóa), mã 2FA, ghi chú, nhãn | Có |
| Thông tin | Nút sao chép tên/mật khẩu; tự xóa clipboard sau 30 giây | Có |
| Thông tin | Trạng thái: đang hoạt động, bị khóa, cần xác minh | Sau |
| Bảo vệ | Mã PIN 6 số là mật khẩu duy nhất: mở app, khóa app (nút khóa, phím tắt, hoặc tự khóa); khi app đang khóa có thể mở bằng PIN hoặc nhập đúng 3 tên tài khoản đã lưu | Có |
| Đồng bộ | Đồng bộ danh sách, mật khẩu và phiên đăng nhập sang máy Windows khác | Sau |
| Dữ liệu | Sao lưu và khôi phục toàn bộ (file mã hóa) | Sau |
| Dữ liệu | Nhập danh sách tài khoản từ Excel/CSV | Sau |
| Giao diện | Tiếng Việt và tiếng Anh, đổi không cần khởi động lại | Có |
| Khởi động | Mở màn chào, tiếp tục như lần trước (mặc định), hoặc các tài khoản chọn sẵn; tự chạy cùng Windows | Có |
| Theme | Hiện đại (mặc định), Sáng, Tối, hoặc theo Windows; đổi không cần khởi động lại (0.57.0) | Có |

## 3. Công nghệ và kiến trúc cách ly tài khoản

Đã chọn **Electron** (giao diện HTML/CSS + React, lõi Node.js), đóng gói file cài `.exe` (tự cập nhật) và `.msi` x64 (cập nhật tay, app báo có bản mới) bằng electron-builder; mỗi bản phát hành kèm zip mã nguồn và `CHECKSUMS.txt`. GitHub Release chỉ đăng tự động cho bản tăng minor trở lên (bản patch chỉ gắn tag, trừ khi đánh dấu phát hành gấp; xem `docs/quyet-dinh.md` 2026-12-19). File cài được làm gọn: thư viện gói sẵn vào app, chỉ giữ ngôn ngữ Chromium vi/en, nén tối đa; tự cập nhật chỉ tải phần đã đổi. Electron kèm Chromium nên Facebook và muse.ai chạy đầy đủ, và có sẵn cơ chế partition để tách phiên cho từng tài khoản.

| Hạng mục | Cách làm |
|---|---|
| Tab tài khoản | Mỗi tab là một `WebContentsView` gắn partition riêng `persist:<ID tài khoản>` |
| Lưu dữ liệu quản lý | SQLite (`node:sqlite`) |
| Mã hóa | AES-256-GCM (`crypto` của Node), khóa sinh bằng Argon2id (`hash-wasm`) |
| Ngủ tab | Background throttling; hết thời gian thì đóng view để trả RAM, partition vẫn giữ đăng nhập |
| Đồng bộ | Google Drive API + đăng nhập Google (OAuth) |
| Song ngữ | i18next, file dịch vi/en |

Cần biết: file cài ~100–150 MB và tốn thêm ~150 MB RAM so với WebView2. Chromium đi kèm phải cập nhật đều (Electron ra bản mới ~8 tuần/lần); app tự cập nhật.

**Cách cho 100 tài khoản không xung đột:**
1. Mỗi tài khoản có ID cố định và partition riêng (`persist:<ID>`). Cookie, localStorage, IndexedDB, cache, quyền trang web nằm trong thư mục riêng của partition.
2. Một app Electron quản lý tất cả partition, mở nhiều tab không sinh ra nhiều trình duyệt đầy đủ.
3. Popup và cửa sổ "Đăng nhập bằng Google/Facebook" bị ép mở trong cùng partition của tab gọi nó.
4. Dữ liệu quản lý lưu trong SQLite; mật khẩu và 2FA mã hóa trước khi ghi.
5. Xóa tài khoản chỉ chuyển vào Thùng rác: bản ghi, mật khẩu và partition giữ nguyên, Khôi phục là dùng tiếp. Chỉ "Xóa vĩnh viễn" trong Thùng rác (có xác nhận) mới xóa hẳn. Xóa loại đưa cả loại và tài khoản của nó vào Thùng rác. Thùng rác được đồng bộ.

## 4. Chạy song song nhiều tài khoản

Giới hạn thật là RAM, không phải xung đột. Máy 8–16 GB chạy được khoảng 15–40 tab cùng lúc (ước lượng, sẽ đo thật ở giai đoạn 1); còn lại đến 1000 tài khoản ở mức ngủ hoặc đóng mà vẫn giữ đăng nhập.

| Mức | Khi nào | RAM mỗi tab (ước) | Nhận thông báo |
|---|---|---|---|
| Đang xem | Tab đang hiển thị (1 tab, hoặc 4–9 ô lưới) | 150–300 MB | Có |
| Chạy nền | Tab được ghim "luôn chạy" | 100–200 MB | Có |
| Ngủ | Không dùng quá X phút (mặc định 20, tối đa 3 tháng) | Giảm mạnh, gần 0 CPU | Không |
| Đóng | Không dùng quá Y phút (mặc định 60, luôn > X) hoặc vượt trần RAM | 0 MB | Không |

- Bấm vào tài khoản đang ngủ/đã đóng: mở lại trong 1–3 giây, vẫn đăng nhập. Tab đã đóng vẫn ở danh sách tab (chữ "đã đóng").
- Ngủ = đóng băng trang (Page Lifecycle "frozen"). Tài khoản "luôn chạy" tự mở ở nền khi mở khóa app. Cài đặt ở Cài đặt > Tab và RAM; riêng từng tài khoản ở hộp Sửa tài khoản (GĐ 2 đợt 4).
- Trần RAM tự đặt theo máy (mặc định 50% RAM, chỉnh 10–90%): khi vượt, đóng tab lâu không dùng nhất tới khi dưới 90% trần, trừ tab đã ghim.
- Bảng điều khiển hiển thị số tab theo từng mức và RAM đang dùng.

| Máy | RAM còn cho app | Tab "chạy nền" ước tính |
|---|---|---|
| 8 GB | ~4 GB | 15–20 |
| 16 GB | ~11 GB | 35–40 |

**Chế độ luân phiên (máy 8 GB):** tự đánh thức từng tài khoản vài phút một lần để kiểm tra tin mới rồi cho ngủ lại. Tin đến chậm vài phút (đã chấp nhận). Tự bật khi riêng các tài khoản "luôn chạy" đã vượt trần RAM: mỗi N phút (mặc định 5) mở tài khoản chờ lâu nhất, đóng tài khoản đã chạy lâu nhất.

## 5. Bảo mật dữ liệu

Mọi dữ liệu nằm trên máy, không gửi lên máy chủ nào, và khóa bằng **mã PIN 6 số**. Đây là mật khẩu duy nhất của app (không có "mật khẩu chính").
- **Có thể không dùng mã PIN** (quyết định 2026-12-21, mặc định khi cài mới): Cài đặt › Bảo mật › "Dùng mã PIN". Không dùng PIN thì khóa dữ liệu do Windows giữ (`safeStorage`), app mở thẳng, không có khóa app; tắt PIN phải nhập PIN hiện tại, bật lại thì đặt PIN mới. Các dòng dưới đây áp dụng khi đang dùng PIN.
- Mở app phải nhập mã PIN (sai 5 lần chờ 1 phút, thêm 5 lần chờ 5 phút); tự khóa sau 15 phút không dùng (chỉnh được). Khi khóa, các tab vẫn chạy và nhận tin; app và MCP bị chặn.
- Mật khẩu tài khoản và 2FA mã hóa AES-256-GCM; khóa dữ liệu ngẫu nhiên được bọc bằng khóa sinh từ mã PIN bằng Argon2id (đổi PIN không mã hóa lại dữ liệu).
- Thư mục profile (cookie) được Chromium bảo vệ bằng Windows DPAPI; nên bật BitLocker.
- Quên mã PIN thì không khôi phục được mật khẩu đã lưu; app nhắc tạo sao lưu mã hóa.

**Hộp thoại mã PIN** (dùng chung cho mọi lúc nhập, đặt, đổi PIN):
- Biểu tượng ổ khóa trong ô vuông bo góc, tiêu đề ("Nhập mã PIN", "Nhập mã PIN mới", "Nhập lại mã PIN mới"...), dòng phụ "Mã PIN gồm đúng 6 chữ số".
- Một ô nhập 6 chữ số (6 ô vuông, gõ số tự nhảy ô, dán được cả 6 số), hiện dấu chấm thay số.
- Một nút chính ("Mở ứng dụng" khi mở app, "Tiếp tục"/"Đổi mã PIN" khi đổi). Không có nút Hủy.
- Đổi PIN ở Cài đặt › Bảo mật gồm 3 bước với cùng ô 6 số: PIN hiện tại → PIN mới → nhập lại PIN mới; hai lần không khớp thì báo lỗi ngay dưới ô nhập.

**Khi app đang khóa:**
- Mở bằng PIN, hoặc nhập đúng 3 tên đăng nhập khác nhau đang có trong app (không phân biệt hoa thường, không tính Thùng rác).
- Sai 5 lần liên tiếp (PIN và 3 tên cộng dồn) → chờ 1 phút, thêm 5 lần sai nữa chờ 5 phút, sau đó mỗi 5 lần sai chờ 5 phút.
- Tắt app rồi mở lại luôn cần mã PIN (3 tên đăng nhập không mở được vì chưa có khóa giải mã).
- Lưu ý: tên đăng nhập thường người khác cũng biết nên cách mở bằng 3 tên yếu hơn PIN. Có công tắc trong Cài đặt để tắt.

## 6. Đồng bộ giữa các máy Windows

Đồng bộ qua một **shared folder trên Google Drive**: không cần cài Google Drive for desktop; trên mỗi máy dán link thư mục vào app và đăng nhập Google một lần, app đọc/ghi qua Google Drive API. Dữ liệu được mã hóa bằng khóa sinh từ mã PIN trước khi rời máy. Không cần máy chủ riêng.

| Dữ liệu | Cách đồng bộ | Ghi chú |
|---|---|---|
| Loại tài khoản, danh sách, ghi chú, nhãn | File thay đổi mã hóa, gộp theo thời gian sửa | Tự động, vài giây |
| Mật khẩu, 2FA | Như trên, AES-256-GCM | Máy mới cần mã PIN |
| Phiên đăng nhập (cookie) | Xuất cookie từ từng profile, mã hóa, máy kia nhập lại | Không chép nguyên profile vì cookie Windows bị khóa theo máy |

- Một tài khoản chỉ mở trên một máy tại một thời điểm: máy kia thấy biểu tượng khóa "đang dùng ở PC-Văn phòng".
- Facebook có thể hỏi xác minh lại khi phiên xuất hiện ở máy mới; app hiện sẵn mật khẩu và 2FA đã lưu.
- Mỗi profile ~20–100 MB; 1000 tài khoản có thể 20–100 GB, nên cache không đồng bộ và có nút dọn cache.
- Ai được chia sẻ folder cũng chỉ thấy file mã hóa.
- Vì sao cần đăng nhập Google một lần: Google cho đọc qua link nhưng không cho ghi nếu không đăng nhập. App dùng scope hẹp nhất (`drive.file`, chỉ thấy file do app tạo).

## 7. Lưu ý về điều khoản nền tảng

App chỉ tách phiên đăng nhập, giống nhiều profile Chrome; không thay đổi việc nền tảng cho phép hay không. Facebook chỉ cho mỗi người một tài khoản cá nhân và có thể khóa khi thấy nhiều tài khoản cùng máy, cùng IP. Với trang/tài khoản quảng cáo doanh nghiệp, cách chính thức là Meta Business Suite. Muse và dịch vụ khác cần xem điều khoản riêng trước khi chạy 100 tài khoản.

## 7a. Chuông thông báo

Một nơi xem mọi lần thêm, sửa, xóa tài khoản, proxy, cookie, ghi rõ người dùng hay AI làm, giữ 90 ngày (0.60.0, `docs/plans/chuong-thong-bao.md`). Nhóm "Cần xử lý" ghim đầu bảng (0.61.0, `docs/plans/canh-bao.md`): proxy lỗi, proxy hết hạn, tài khoản bị đăng xuất, kèm thông báo Windows.

## 7b. MCP cho Claude và AI agent khác

App chạy kèm MCP server trên máy (chỉ 127.0.0.1, cần token) để Claude Desktop, Claude Code và agent khác quản lý tài khoản, mở/đóng tab và đọc trang. Bật sẵn từ 0.37.0 (máy đã tự tắt thì giữ tắt), tắt được theo loại/tài khoản; từ 2026-12-24 AI làm được gần như mọi việc trong app (`docs/plans/mcp-toan-quyen.md`), trừ đọc cookie, tên đăng nhập, mật khẩu; việc không hoàn tác được phải được duyệt trên app; mọi lệnh ghi nhật ký (giữ 90 ngày, từ 2026-12-19); khóa theo PIN từ giai đoạn 2. Thao tác trên trang (bấm, gõ, cuộn, chờ, tải file lên, chờ tải về) có từ 0.32.0, theo công tắc "Cho AI thao tác trên trang" của từng loại (bật sẵn mọi loại từ 2026-12-24), dùng trước cho muse.ai (`docs/huong-dan-muse-ai.md`, quyết định 2026-12-21). Từ 0.33.0 học theo Claude in Chrome, dùng chung cho mọi trang: chụp tab ẩn, ảnh nhỏ sau mỗi thao tác, tìm/chờ phần tử, gộp bước, mở tab ở nền, "Ghi chú cho AI" theo loại (`docs/huong-dan-ghi-chu-ai.md`). Chi tiết trong `giai-doan-1.md` mục 7.

Khi AI đang dùng tab, app hiện dấu hiệu ở mọi màn (bảng nổi, thanh bên, tab trang, viền và dòng báo trong trang) và có nút Dừng AI cho từng tab hoặc mọi tab (0.55.0, `docs/plans/dau-hieu-ai.md`).

## 8. Lộ trình

Tổng ~6–7 tuần (ước lượng). Mỗi giai đoạn kết thúc bằng một lần chủ dự án dùng thử.

| Giai đoạn | Thời gian | Nội dung | Kiểm tra cuối |
|---|---|---|---|
| 1. Bản mẫu | ~2 tuần | Thêm loại, tài khoản; tab, cách ly profile; đo RAM máy 8 GB; MCP cho Claude/AI agent (quản lý, tab, đọc trang); quy trình phiên bản, file cài `.exe` tự đăng lên GitHub Releases, tự cập nhật và màn "Có gì mới" (đợt R1–R3). Chi tiết: `giai-doan-1.md` | Thử 10 tài khoản Facebook + điều khiển qua Claude |
| 2. Bản dùng được | ~2 tuần + ~4,5 ngày làm mới giao diện | Mã hóa mật khẩu; ngủ tab, trần RAM; tìm kiếm, song ngữ (lưới hoãn); Thùng rác, chọn nhiều, khóa PIN. Làm mới giao diện (đợt UI-1…UI-5, `docs/plans/ui-ux-ke-hoach.md`) chen trước đợt 3. Chi tiết và 7 đợt: `giai-doan-2.md` (đang làm) | Dùng thật 1 tuần |
| 3. Đồng bộ | ~1–2 tuần | Thư mục Google Drive; xuất/nhập cookie; khóa theo máy | Thử trên 2 máy |
| 4. Hoàn thiện | ~1 tuần | Sao lưu, nhập Excel; trạng thái tài khoản; ký số file cài | — |

## 9. Đã chốt và câu hỏi còn mở

Xem `quyet-dinh.md`. Không còn câu hỏi mở. Bước tiếp theo: chủ dự án duyệt để bắt đầu giai đoạn 1.
