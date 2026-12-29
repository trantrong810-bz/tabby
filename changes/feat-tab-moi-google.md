---
bump: minor
---

## User

- Bấm + hoặc Ctrl+T là mở Google ở một tab mới chưa thuộc tài khoản nào. Chọn tài khoản cho tab ở ô cạnh thanh địa chỉ, hoặc vào trang, đăng nhập rồi lưu thành tài khoản
- Đặt tên cho trình duyệt riêng: chuột phải ở thanh bên và chọn "Đặt tên trình duyệt", hoặc nhấn F2. Để trống thì trình duyệt mang tên như trước
- Tìm được trình duyệt theo tên bạn đặt ở ô lọc của thanh bên
- AI đặt được tên trình duyệt và mở được tab mới trong trình duyệt đang có

## Developer

- `openNewTab` creates an untyped blank browser (`BlankBrowser.typeId` null) in the slot of the viewed tab; Google search pages are never offered for saving.
- `TabManager.names`, `TabsSnapshot.browserNames` and the startup session keep user-given browser names.
- MCP: new tool `rename_browser`, `open_blank_browser` accepts `in_browser_of`, `list_tabs` returns `browser_name`.
- After Ctrl+T the address box keeps the keyboard focus even when the page fails to load.
