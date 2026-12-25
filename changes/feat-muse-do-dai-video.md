---
bump: minor
---

## User

- Quản lý tài khoản: cột "Video" đổi thành "Video hôm nay", ghi số video và tổng độ dài (ví dụ 2 / 0:06); rê chuột vào tiêu đề để xem giải thích
- Cột Hạn mức ghi phần đã dùng của tuần và số token bổ sung còn lại; trỏ vào dòng Bổ sung để xem cả hai số
- Sửa lỗi "Không đọc được khung chat" với tài khoản Muse đang hiện tiếng Việt

## Developer

- feat(ui): videos today show count / total length (`muse_messages.seconds`), quota cell shows the used part, `ColumnTip`
- feat(mcp): `get_muse_usage` returns `video_seconds_today` and `videos_without_length`
- fix(main): `muse-reader` and `muse-parse` understand Muse pages in Vietnamese
