# Khi khởi động: màn chào, tiếp tục như lần trước, tài khoản chọn sẵn

Chủ dự án yêu cầu 2026-12-29: "làm các feature như ảnh" (ảnh mục "On startup" của Chrome), xem ảnh mẫu rồi chọn 1A 2A 3A 4A. Một PR, bản minor.

## Quyết định

- Nhóm **"Khi khởi động"** ở Cài đặt › Chung, trên nhóm "Khác", có ba lựa chọn và ô "Tự chạy cùng Windows" (chuyển từ "Khác" sang):
  1. **Mở màn chào**: chỉ tài khoản "Luôn chạy" tự mở (như trước bản này).
  2. **Tiếp tục như lần trước** (**1A, bật sẵn**): mở lại các trình duyệt riêng và tab đang mở lúc thoát, đúng số thứ tự, đúng tab đang xem.
  3. **Mở các tài khoản chọn sẵn**: danh sách tài khoản, mỗi tài khoản mở ở trang chủ (**3A**); nút "Dùng các tài khoản đang mở".
- **2A**: tài khoản mở lại được tải lần lượt ở nền để nhận tin nhắn ngay. Mỗi trình duyệt tải tab đang xem, tab khác tải khi chuyển tới (như tab đã đóng để trả RAM).
- **4A**: DeepSeek hết số dư (-0,02 USD, 2026-12-29), chủ dự án cho Claude viết hết đợt này.
- Tài khoản "Luôn chạy" vẫn tự mở và trình duyệt "Trống" vẫn giữ ở cả ba lựa chọn.

Claude chọn: chạm trần RAM thì thôi tải thêm (trừ "Luôn chạy"), tài khoản còn lại vẫn ở thanh bên, bấm vào thì tải; lựa chọn 3 cho xem tài khoản đầu danh sách; danh sách trống thì như màn chào; tài khoản đã xóa thì bỏ qua, khôi phục từ Thùng rác thì lại có trong danh sách.

## Cách làm

- `src/main/startup.ts` (không phụ thuộc Electron): đọc/ghi lựa chọn, nhớ phiên (`startup.session` trong bảng settings, ghi trễ 1 giây, ghi ngay khi thoát), và dựng lại lúc mở khóa lần đầu. Chưa dựng lại xong thì không ghi, để không mất phiên cũ khi app bị tắt ở màn nhập PIN.
- `TabManager.restore` nhận số thứ tự và tài khoản (id dương); `TabManager.prepare` thêm tài khoản ở trang chủ mà chưa tải.
- `TabLifecycle.openAlwaysOn(restored)`: "Luôn chạy" trước, rồi tới các tài khoản vừa dựng lại, cách nhau 1,5 giây.
- Kiểu và IPC: thêm `startupMode`, `startupAccounts` vào `AppBehavior`.

## Ảnh hưởng MCP

- `get_app_info`, `update_app_settings` thêm `on_startup` (`welcome`, `continue`, `accounts`) và `startup_account_ids`. AI chỉ thấy và đổi được tài khoản đang cho AI dùng; tài khoản khác trong danh sách được giữ nguyên và báo bằng `startup_hidden_accounts` (chỉ số lượng). Không có tool mới.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Toàn bộ (4A) |
| DeepSeek | Không có task: hết số dư |
