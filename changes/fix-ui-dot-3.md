---
bump: minor
---

## User

- Thanh công cụ của tab: ba nút Chép tên đăng nhập, Chép mật khẩu, Chép mã 2FA gộp thành một nút "Đăng nhập ▾"; mã 2FA và số giây còn lại nằm trong menu. Thanh địa chỉ không còn bị bóp hẹp hay bị đè ở cửa sổ nhỏ
- Menu chuột phải của tài khoản ở thanh bên giống hệt menu ⋯ trong Quản lý tài khoản: Bật, Đi tới, Sửa, Đóng tab, Bật/Tắt luôn chạy, Xóa
- Mọi menu dùng được bằng bàn phím: mở là chọn sẵn mục đầu, phím mũi tên để đi, Esc để đóng (menu chuột phải của thanh địa chỉ trước đây không đóng được bằng Esc)
- Quản lý proxy: cột Thao tác chỉ còn nút ⋯ như Quản lý tài khoản; ô chọn và ID đứng yên khi cuộn ngang
- Trang báo proxy không kết nối được hiện theo ngôn ngữ của app
- Sửa nhiều tài khoản: mỗi mục là một ô tick mang tên mục, tick thì mới hiện ô để sửa
- Form báo mọi ô sai cùng lúc, không phải sửa từng lỗi một
- Quản lý tài khoản: cột mặc định hẹp hơn, cửa sổ 1280 thấy tới cột Trạng thái và Luôn chạy; tên proxy dài không còn che chữ "lỗi"
- Thanh bên: tên loại không còn bị cắt khi bên phải còn chỗ (nút + và ⋯ chỉ hiện khi rê chuột); thanh cuộn không chạy đè lên ô tìm
- Cookie và nhật ký MCP khi trống hiện thông báo ở giữa; nút Đóng của hộp cookie là nút phụ
- Sửa nhiều chỗ lệch giao diện: chữ trong ô nhập của hộp tài khoản, loại tài khoản, cookie bị in đậm; ô của hộp proxy lệch nhau ở cửa sổ nhỏ; hộp đổi mã PIN có khoảng trống lớn; tab trang co lại khi còn chỗ; lệnh MCP dài phải cuộn ngang; nhãn "Số tab thử" ở Đo RAM; ô tìm bị cắt chữ; nút "Đóng tab" hàng loạt hiện khi không có tab nào mở

## Developer

- New shared components: Field (label/input/hint/error), MenuList + RowActionsMenu (focus first item, arrow keys, Esc returns focus), EmptyState; account-menu.ts shared by Sidebar and AccountsTable; field-errors.ts collectFieldErrors() to report every invalid field when validators stop at the first
- CredentialBar is a single menu button; TOTP polled only while the menu is open; menu hides the page view via onPopupChange
- AddressBar context menu uses MenuList; Sidebar menus use MenuList; sidebar list scrolls in .sidebar-scroll (header outside the scroller)
- IPC app:setLanguage (vi/en only) so main renders proxyErrorPage in the UI language
- CSS: .form-fields replaces legacy .form in dialogs, .security-screen form scoped to :not(.dialog-form), proxy dialog subgrid, page-tab width, address-bar min-width 240px, narrower accounts table defaults
- Prevention: scripts/checks/ui-patterns.test.ts blocks legacy patterns (select without .input, hand-made role="menu", label-wrapped inputs in dialogs, sticky actions column, screen form CSS leaking into dialogs, hand-made ⋯); scripts/e2e/ui-audit-full.mjs + layout-checks.mjs tour every screen at 1280/900 vi/en and fail on layout problems
- Docs: docs/plans/sua-giao-dien-dot-3.md, docs/ra-soat-sua-giao-dien-dot-3.md, before/after shots in docs/screenshots/sua-giao-dien-dot-3/, tabby-ui skill and DESIGN.md updated, decision in docs/quyet-dinh.md
