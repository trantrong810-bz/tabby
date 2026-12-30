---
bump: patch
---

## User

- Con trỏ bàn phím ở yên chỗ bạn đang gõ khi các tài khoản khác tải ở nền, kể cả lúc vừa mở app
- Lưu tài khoản xong là gõ tiếp được ngay vào trang
- Ở Cài đặt, phím Esc trong hộp đặt mã PIN chỉ đóng hộp đó, không đóng cả Cài đặt

## Developer

- Add `src/main/page-focus.ts`: pages loading in the background give the keyboard focus back to the viewed page or the app UI
- Add IPC `tabs:focusPage`, called by the renderer once the page is shown again (`usePageFocus`), instead of focusing from `tabs:saveAccount` while the page is still hidden
- Ignore `cancel` events of nested dialogs in `SettingsScreen`
- Run `luu-tai-khoan-moi-tab` in the e2e suite; wait for restored tabs before counting page loads
