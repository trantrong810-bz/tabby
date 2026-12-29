---
bump: minor
---

## User

- Lưu tài khoản không còn mở thêm trình duyệt riêng: tab đang xem chuyển ngay sang tài khoản vừa lưu, vẫn ở chỗ cũ và đúng địa chỉ
- Cập nhật được cả tài khoản đang mở; Tabby báo trước vì các tab của tài khoản đó sẽ tải lại
- Tắt rồi mở lại Tabby không còn mất nút Lưu khi có người mới đăng nhập, và tab đã lưu vẫn tiếp tục cập nhật đăng nhập cho tài khoản của nó

## Developer

- `moveToAccount` creates the tab of the saved account in the same strip position, or goes to the account when it is already open.
- `BlankBrowsers` keeps the changed person (`own`) and the syncing links of restored browsers; `settle` runs after the session is restored and only for browsers that were not brought back.
- Updating an open account copies cookies once, reloads its tabs and keeps the keyboard focus on the viewed page.
- MCP: `save_browser_account` accepts `update_account_id` for open accounts; `move` reopens the page in the same browser.
