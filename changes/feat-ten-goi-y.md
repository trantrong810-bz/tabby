---
bump: minor
---

## User

- Cột "Tên" ở Quản lý tài khoản đổi thành "Tên gợi nhớ"; hộp Thêm, Sửa, Nhập và Xuất tài khoản cũng dùng tên mới. File CSV cũ vẫn nhập được.

## Developer

- Rename `Account.label` to `nickname` in types, IPC, column keys and i18n; the SQLite column stays `label`
- MCP: `create_account` and `update_account` take `nickname` instead of `label`, account results return `nickname`
- Saved column list, sort and widths with the old `label` key are read as `nickname`
