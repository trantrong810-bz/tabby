---
bump: minor
---

## User

- Một trình duyệt riêng chứa được nhiều tài khoản: mỗi tab có đăng nhập và proxy của tài khoản mình, không lẫn nhau. Mở một tài khoản vẫn mở một trình duyệt riêng như trước
- Thêm tài khoản vào trình duyệt đang xem: bấm + rồi chọn ở ô tài khoản, hoặc chuột phải tài khoản và chọn "Mở trong trình duyệt đang xem"
- Thanh bên liệt kê các tài khoản của cùng một trình duyệt; tên trình duyệt lấy theo tab đầu tiên
- Đổi tài khoản ở ô chọn chỉ đổi tab đang xem, các tab khác giữ nguyên
- AI mở được nhiều tài khoản trong cùng một trình duyệt

## Developer

- `TabManager` lets several `TabEntry` share a `slot`; tab order lives in `strips` and is published as `TabsSnapshot.pageOrder`
- New `openTabIn`, `showPage`, `closeInStrip`, `reopenInStrip`, `arrange`; `closed-pages.ts` keeps one list with the browser of each page; the startup session stores the tab order
- Sidebar rows come from `openBrowsers`; `SwitchAccountDialog` and its setting are removed
- MCP: `list_tabs` returns `browser_number`; `open_account_tab` accepts `in_browser_of`
- E2E: `scripts/e2e/nhieu-tai-khoan-mot-trinh-duyet.mjs`; shared `mainWindow` helper
