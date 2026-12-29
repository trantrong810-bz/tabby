# Tab mới mở Google, đặt tên trình duyệt riêng

Chủ dự án yêu cầu ngày 2026-12-29:

- "khi ấn + mở tab mới, hiện trang chủ của google (google.com)"; "phần tài khoản hiện ở tab mới sẽ để trống"; chọn "Tab trống, chưa thuộc ai".
- "cho phép đặt tên trình duyệt riêng. Nếu để trống thì mặc định như hiện tại".

Thay mục 1A của `moi-tai-khoan-mot-tab.md` ở phần nút +: nút + không còn theo tài khoản của tab đang xem. Link mở tab mới vẫn theo tài khoản của trang.

## Tab mới

| Việc | Kết quả |
|---|---|
| Nút +, Ctrl+T | Tab "Trống" ở `https://www.google.com/`, cuối dải tab của trình duyệt đang xem. Phiên riêng, chưa có loại (`typeId` null), không proxy |
| Chọn tài khoản ở ô chọn | Tài khoản thế chỗ tab đó |
| Vào trang của một loại rồi đăng nhập | Nút Lưu tài khoản như mọi tab "Trống" |
| Trang tìm kiếm Google | Không mời lưu, không hỏi khi đóng |
| Ctrl+W | Đóng khi tab còn ở Google; đã sang trang khác thì chỉ đóng bằng nút, có hỏi |
| Tắt mở app | "Tiếp tục như lần trước" giữ tab; hai lựa chọn kia bỏ tab chưa dùng tới |

## Tên trình duyệt

- Chuột phải hàng của trình duyệt › "Đặt tên trình duyệt", hoặc F2: sửa ngay tại hàng. Enter hoặc bấm ra ngoài thì lưu, Esc bỏ, để trống thì về tên mặc định (tên tab đầu tiên). Tối đa 60 ký tự.
- Tên thuộc về trình duyệt, không thuộc tài khoản: đổi hay thêm tài khoản vẫn giữ tên, đóng trình duyệt thì mất tên, tắt mở app thì còn.
- Trình duyệt có nhiều tài khoản đặt tên ở dòng của trình duyệt. Ô lọc thanh bên tìm được theo tên này.
- Giữ ở `TabManager.names` theo `slot`, `TabsSnapshot.browserNames`, nhớ trong phiên ở `startup.ts`.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Toàn bộ: DeepSeek hết số dư (-0,02 USD ngày 2026-12-29) |
| DeepSeek | Không có |

## Ảnh hưởng MCP

- `open_blank_browser`: thêm `in_browser_of`, thêm tab "Trống" như nút +. Có loại đang tắt AI thì từ chối, vì tab chưa có loại có thể vào trang của loại đó; AI cũng không thấy các tab này.
- `rename_browser` (mới, tổng 67 tool): đặt hoặc bỏ tên trình duyệt. `list_tabs` có `browser_name`.
- Sửa `MCP_INSTRUCTIONS` và `docs/huong-dan-ghi-chu-ai.md`. Không tool nào đọc thêm dữ liệu nhạy cảm.

## Kiểm tra

Test đơn vị từng dòng ở trên; e2e `nhieu-tai-khoan-mot-trinh-duyet.mjs` (tab mới, đặt tên, tắt mở app, ảnh ba theme) và `phim-tat-chrome.mjs` (Ctrl+T, Ctrl+W, con trỏ bàn phím).
