---
bump: minor
---

## User

- Chuột phải vào tài khoản Muse chỉ còn một mục “Đọc lại số liệu Muse”: bấm một lần là đọc lại hạn mức, video và tác vụ của mọi tài khoản đang chọn
- Khi đọc nhiều tài khoản Muse, kể cả lúc mở app, hạn mức của tất cả hiện ra trước, rồi mới tới video và tác vụ
- Chú thích trong bảng tài khoản có kiểu mới: hộp nền tối, có mũi nhọn chỉ đúng chỗ được giải thích

## Developer

- MuseWatcher reads the limits of all accounts before any chat when several accounts are read at once (`phase` on a round); single, periodic and MCP reads still use one visit
- IPC `muse:read` takes only account ids and always reads both parts; `validateMusePart` removed
- New `Tooltip` component with an arrow replaces `ColumnTip`, used by `InfoTip`; `MenuEntry.info` adds an (i) to a menu entry
- New tokens `--tooltip-bg`, `--tooltip-text` in all three themes
