---
bump: minor
---

## User

- Màn Quản lý tài khoản và Quản lý proxy: bấm chuột phải vào hàng để xem mọi thao tác, không còn cột Thao tác
- Sửa và lưu ngay trong ô của bảng: bấm lại vào ô của hàng đang chọn hoặc nhấn F2
- Chọn hàng như chọn file trong Windows (Ctrl, Shift, phím mũi tên, Ctrl+A, Delete), ở cả bảng và thanh bên
- Chuột phải khi đang chọn nhiều tài khoản thì làm cho tất cả tài khoản đang chọn
- Trang web không tải được giờ hiện lý do và nút Thử lại, không còn trang trắng
- Không còn xóa nhầm tài khoản đang bị bộ lọc ẩn
- Rời mục Cài đặt khi chưa bấm Lưu thì Tabby hỏi lại
- Nhập sai mã PIN thì gõ lại được ngay; con trỏ luôn ở ô trống đầu tiên
- Sửa nhiều lỗi hiển thị: menu bị cắt, ô nhập sai không có viền đỏ, chữ sát viền, menu Xuất cookie

## Developer

- Add useRowTable, CellEditor, TableStatusBar and row-selection; drop the actions and checkbox columns and RowActionsMenu
- Make menus and the sidebar filter panel float with position: fixed and flip near the window edge (floating.ts)
- Let accountMenuItems act on a list of accounts, shared by the sidebar and the accounts table
- Show load-error-page.ts for failed main-frame loads that are not proxy errors
- Add SettingsDirtyContext and useFocusInvalid for settings and dialogs
- Keep PIN focus on the first empty box and restore it after a failed check
- Add ui-audit-states.mjs and new layout checks; add regression tests written by DeepSeek
