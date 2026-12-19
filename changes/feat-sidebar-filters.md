---
bump: minor
---

## User

- Thanh bên gọn hơn: bỏ mục "Đang mở", thay bằng nút lọc cạnh ô "Lọc theo tên…"
- Nút lọc cho chọn Đang mở, Đang ngủ, Luôn chạy và từng loại tài khoản; mỗi bộ lọc hiện thành một chip, bấm x để bỏ
- Mỗi dòng tài khoản cho biết tab đang chạy, đang ngủ hay đã đóng, có ghim nếu luôn chạy; đóng tab bằng menu ⋯ của dòng

## Developer

- Remove `TabBar` (sidebar "open tabs" list); `Sidebar` gets `tabStatusFor` and `onCloseTab`, in-memory status/type filters AND-combined with the text filter, chips and a filter menu (`menuitemcheckbox`)
- Account rows: running dot, hollow dot for sleeping/unloaded, pin for always-on; "Đóng tab" in the row menu when a tab is open
- e2e `gd1-dot3-isolation` and `gd1-dot5-metrics` now use sidebar rows instead of the removed tab list
- Written entirely by Claude at the owner's request (no DeepSeek); the `## User` section was written by Claude, not ChatGPT
