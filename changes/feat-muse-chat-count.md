---
bump: minor
---

## User

- Cột Video và Tác vụ của tài khoản Muse đếm đúng theo khung chat, cả chat chính lẫn chat phụ, chỉ tính hôm nay
- Cột Tác vụ cho biết bạn đã gửi bao nhiêu yêu cầu tạo video và bao nhiêu yêu cầu đã có video
- Mở app là số liệu Muse tự cập nhật; tài khoản đang mở được cập nhật lại mỗi 5 phút, có ghi giờ cập nhật
- Thanh hạn mức tuần chuyển vàng khi còn dưới 20%, đỏ khi hết tuần dù còn token bổ sung
- Menu chuột phải ở Quản lý tài khoản gọn hơn: chia nhóm rõ ràng, mục ít dùng nằm trong "Hiện thêm lựa chọn"
- Thêm "Đọc lại “Video” và “Tác vụ”" vào menu chuột phải, tách riêng với "Đọc lại hạn mức"

## Developer

- Count videos and video requests of today from the Muse chats (`muse-chats.ts`, `muse_messages` and `muse_chat_reads`, migration 24) instead of Library and Activity; no message text is stored
- New read schedule in `MuseWatcher`: all accounts at start, chats of viewed and running accounts every 5 minutes, at most 3 hidden pages
- MCP: `refresh_muse_usage` takes `part`; `get_muse_usage` returns `video_requests_today`, `video_requests_with_video`, `chats_read_at`, `chats_read_error`; remove `report_muse_result` (65 tools)
- `MenuList` supports a one-level side submenu (`children`)
