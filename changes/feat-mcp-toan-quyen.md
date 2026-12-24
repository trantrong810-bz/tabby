---
bump: minor
---

## User

- AI (Claude và agent nối qua MCP) giờ làm được gần như mọi việc trong app: sửa loại và tài khoản, mở nhiều trang, trình duyệt "Trống", proxy, Thùng rác, file tải về. AI vẫn không đọc được cookie, tên đăng nhập và mật khẩu.
- Mọi loại tài khoản được bật sẵn cho AI. Loại hoặc tài khoản nào không muốn AI thấy thì bỏ tích ở Cài đặt › MCP cho AI.
- Chuyển vào Thùng rác không còn hỏi. Việc không hoàn tác được như xóa vĩnh viễn, xóa proxy hay xóa cookie thì AI vẫn phải hỏi bạn trên app.

## Developer

- Add 30 MCP tools (58 in total) in `src/main/mcp/manage-tools.ts`; shared visibility rules move to `src/main/mcp/scope.ts`
- MCP: account results no longer return `username`; every text result and error is scrubbed of usernames; search ignores them
- MCP: tab tools accept blank browsers (negative ids) and report failed loads as `load_error`
- Migration 18 turns on AI access and page control for every account type; new types start with both on
