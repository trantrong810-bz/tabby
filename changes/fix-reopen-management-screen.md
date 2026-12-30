---
bump: patch
---

## User

- Sửa lỗi đang ở màn Quản lý tài khoản hoặc Quản lý proxy mà mở mục khác thì bảng vẫn chọn mục cũ

## Developer

- Rebuild the open management screen when it is opened again with a selection
- Give the standalone bridge tests 30 seconds: they start a real .exe and came close to the 5 second default on CI
