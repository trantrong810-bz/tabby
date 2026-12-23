---
bump: minor
---

## User

- Thanh bên giờ chỉ hiện các tài khoản đang mở, xếp dưới từng loại và có số thứ tự; tài khoản chưa mở nằm ở Quản lý tài khoản
- Có ô chọn tài khoản cạnh thanh địa chỉ: đổi sang tài khoản khác ngay tại chỗ, tài khoản cũ không bị đăng xuất
- App hỏi trước khi đổi tài khoản làm đóng các tab phụ; tắt hoặc bật lại lời hỏi ở Cài đặt › Chung
- "Chọn tất cả kết quả" ở Ctrl+K giờ chọn trong Quản lý tài khoản
- Đăng nhập được lưu xuống ổ đĩa sau vài giây, tắt máy đột ngột cũng ít bị mất
- Cột Cookie ở Quản lý tài khoản tự cập nhật số

## Developer

- `TabState.slot`: smallest free number, assigned by `TabManager` on open and released on close
- `TabManager.switchAccount` and IPC `tabs:switchAccount`: replace a browser's tabs with another account's home page in its own partition
- `cookie-flush.ts` flushes a partition 3 s after its first cookie change; `cookies:countChanged` pushes the new count to the renderer
- Sidebar lists open browsers only; account drag and drop and the "Open" filter chip are gone (IPC `accounts:reorder` is now unused by the UI)
- New `AccountPicker`, `SwitchAccountDialog`, `browser-list.ts`, `switch-warning.ts`; e2e `scripts/e2e/trinh-duyet-rieng.mjs`
- Older batch-specific e2e scripts that open accounts from the sidebar are not updated
