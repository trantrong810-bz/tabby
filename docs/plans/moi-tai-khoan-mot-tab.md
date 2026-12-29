# Mỗi tài khoản là một tab, một trình duyệt chứa được nhiều tài khoản

Chủ dự án yêu cầu ngày 2026-12-29 và chọn 1A 2A 3A 4A 5A. Bản minor, sau 0.70.0. Chưa viết code trước khi ảnh mẫu được duyệt.

## Yêu cầu

- Trình duyệt riêng chỉ là khung chứa tab. Mỗi tab thuộc một tài khoản, có đăng nhập và proxy của tài khoản đó.
- Mở một tài khoản vẫn mở một trình duyệt riêng như trước.
- **1A**: một tài khoản có nhiều tab được; link mở tab mới và nút + theo tài khoản của tab đang xem.
- **2A**: một tài khoản không mở ở hai trình duyệt cùng lúc; mở lại thì tới chỗ đang mở.
- **3A**: thêm tài khoản vào trình duyệt bằng nút + rồi chọn ở ô tài khoản, hoặc chuột phải tài khoản › "Mở trong trình duyệt đang xem". Kéo tab giữa hai trình duyệt để sau.
- **4A**: trình duyệt có từ hai tài khoản thì thanh bên có một dòng cho trình duyệt, các tài khoản thụt vào dưới. Tên dòng đó là tên (icon loại, ID, tên gợi nhớ) của tab đầu tiên, tab đầu đổi thì tên đổi theo (chủ dự án chốt 2026-12-29). Có một tài khoản thì trông như cũ.

## Thiết kế

Giữ nguyên `TabEntry` theo từng tài khoản (partition, proxy, ngủ, trần RAM, luôn chạy, AI, MCP đều đang tính theo tài khoản). Chỉ thêm một lớp khung:

- `slot` là số của trình duyệt. Trước đây mỗi `TabEntry` một số, nay nhiều `TabEntry` cùng số được. Không đổi id nào, không cần migration.
- `TabManager` giữ thứ tự tab của từng trình duyệt (danh sách id trang theo `slot`); `TabState` thêm vị trí từng trang để dải tab vẽ gộp mọi tài khoản cùng số.
- Đang xem = một tài khoản và trang đang xem của nó, như cũ. Bấm tab của tài khoản khác thì đổi cả hai trong một lần.
- Ngủ và đóng để trả RAM vẫn theo tài khoản: tài khoản không xem ở cùng trình duyệt vẫn ngủ được.

Hành vi:

| Việc | Kết quả |
|---|---|
| Ô chọn tài khoản, tài khoản chưa mở | Chỉ tab đang xem đổi, giữ đúng chỗ. Đó là tab duy nhất của tài khoản cũ thì tài khoản cũ đóng; là trang chủ mà còn tab khác thì tab kế thành trang chủ |
| Ô chọn tài khoản, tài khoản đang mở | Tới chỗ đang mở, không đổi gì ở trình duyệt này |
| Nút +, Ctrl+T, link mở tab mới | Tab mới cùng tài khoản với tab đang xem, đặt sau tab đang xem |
| Đóng trang chủ | Được khi đó là tab duy nhất của tài khoản và trình duyệt còn tài khoản khác; còn lại như cũ |
| Ctrl+Tab, Ctrl+1…9 | Đi qua mọi tab của trình duyệt |
| Ctrl+Shift+T | Mở lại tab vừa đóng gần nhất của trình duyệt, đúng tài khoản của nó |
| Đóng ở dòng trình duyệt | Đóng mọi tài khoản trong đó. Đóng ở dòng tài khoản thì chỉ đóng các tab của tài khoản đó |
| Khởi động "Tiếp tục như lần trước" | Dựng lại đúng khung và thứ tự tab; phiên của 0.70.0 đọc được |
| Trình duyệt "Trống" | Tab "Trống" nằm chung được với tài khoản; chọn tài khoản cho nó thì cũng chỉ đổi tab đó |

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Toàn bộ. Chủ dự án cho phép ngày 2026-12-29 ("Em viết hết"), DeepSeek hết số dư |
| DeepSeek | Không có |

Thứ tự: `tabs.ts` và test; kiểu, IPC, phiên khởi động; thanh bên, dải tab, ô chọn; MCP; e2e và ảnh.

## Ảnh hưởng MCP

- `list_tabs`: thêm số trình duyệt và thứ tự tab của từng tài khoản. Trình duyệt có tài khoản AI không được thấy thì không nói có tài khoản đó.
- `open_account_tab`: thêm tham số để mở trong trình duyệt của tài khoản khác.
- `switch_browser_account`: chỉ đổi tab đang xem; sửa mô tả.
- `close_tab`: đóng các tab của một tài khoản, không đóng tài khoản khác cùng trình duyệt; sửa mô tả.
- Sửa `MCP_INSTRUCTIONS` và `docs/huong-dan-*-ai.md` cho khớp. Không tool nào đọc thêm được dữ liệu nhạy cảm.

## Kiểm tra

- Test đơn vị từng dòng của bảng trên. Đăng nhập, proxy của hai tài khoản cùng trình duyệt không lẫn nhau.
- E2E với trang giả: hai Facebook và một Muse chung một trình duyệt, đổi tài khoản một tab, tắt mở app, ngủ, đóng.
- Ảnh app thật ở ba theme, hai cỡ cửa sổ, tiếng Việt và tiếng Anh.
