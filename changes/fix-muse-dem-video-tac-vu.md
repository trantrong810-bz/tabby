---
bump: patch
release: true
---

## User

- Sửa lỗi cột Video và Tác vụ của tài khoản Muse không cập nhật: có video hay việc mới trên trang Muse đang mở thì Tabby tự đọc lại sau ít phút, không chờ 30 phút
- Cột Tác vụ đếm cả việc bạn tự làm trên Muse, không chỉ việc AI làm
- Cột Video và Tác vụ ghi rõ khi không đọc được trang Muse, thay vì đứng yên ở số cũ

## Developer

- Read the Activity panel of muse.ai in the hidden reader and count tasks in `muse_activity` (migration 23), merged with reported results without double counting
- Peek at open Muse pages every 30 s and read again when a new task or video shows up; retry failed reads after 2 minutes, three times
- `get_muse_usage` returns `tasks_done`, `tasks_failed`, `videos_read_failed`, `tasks_read_failed` instead of `reported_done`, `reported_failed`
