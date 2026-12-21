---
bump: minor
---

## User

- Có sẵn 5 loại tài khoản mới: Gmail, ChatGPT, Claude, Gemini và YouTube, mở đúng trang chính của từng dịch vụ.
- Mỗi loại mới đã có sẵn ghi chú mẫu để AI biết cách làm việc với trang đó; bạn có thể sửa trong Cài đặt › MCP cho AI.
- Nếu bạn đã tự tạo loại cùng tên thì app giữ nguyên loại của bạn, không tạo trùng.

## Developer

- Migration 13 seeds Gmail, ChatGPT, Claude, Gemini and YouTube account types with home_url, color and sample ai_notes; skips a name already in use (case-insensitive), like migration 5.
- Tests: db migration 13 test; repository tests updated for 7 built-in types.
- Docs: decision row in docs/quyet-dinh.md, note in docs/huong-dan-ghi-chu-ai.md.
