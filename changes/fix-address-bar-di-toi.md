---
bump: minor
---

## User

- Trang phụ trong tài khoản: gõ địa chỉ không có `https://` (ví dụ `google.com`) rồi Enter giờ đi được, trước đây không làm gì
- Màn Quản lý tài khoản: nút "Bật" chạy tài khoản ở nền mà vẫn ở lại màn quản lý; nút "Đi tới" (hoặc nhấp đúp) bật và chuyển sang tài khoản đó. Nút "Bật" khi chọn nhiều cũng chạy ở nền

## Developer

- AddressBar form is noValidate so the browser no longer blocks scheme-less input in the type=url field
- Add tabs:openBackground IPC (TabManager.ensureRunning) and api.openTabInBackground; account manager rows get onTurnOn
