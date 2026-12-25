---
bump: minor
---

## User

- Hộp Thêm tài khoản gọn hơn: chọn loại trước, có thể nhập cookie ngay lúc tạo, tên đăng nhập và mật khẩu nằm cùng một hàng.
- Ô mật khẩu của tài khoản và proxy có nút hình con mắt để hiện hoặc ẩn mật khẩu, xem được cả mật khẩu đã lưu. Muốn xóa mật khẩu thì xóa trống ô rồi bấm Lưu.
- Tài khoản để trống tên gợi nhớ được tự đặt tên một con vật, không lặp lại tên đã dùng. Tài khoản cũ chưa có tên cũng được đặt tên.
- Danh sách chọn loại tài khoản có icon trước tên; danh sách chọn proxy có chấm xanh, đỏ cho biết proxy còn hoạt động hay không.
- Ở màn Quản lý tài khoản, nút Nhập và nút Xuất gộp thành một nút Nhập/Xuất.

## Developer

- Add `PasswordInput` and `IconSelect` (customizable select) and use them in every password, account type and proxy field.
- Fill blank nicknames in `createRepository` from a fixed animal list; names are kept in `used_nicknames` (migration 20) and never reused.
- Add IPC to reveal a saved account or proxy password on demand, and to read and write draft cookie files.
- MCP: `create_account` and `update_account` describe the automatic nickname; passwords stay write-only.
