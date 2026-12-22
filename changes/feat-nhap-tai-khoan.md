---
bump: minor
---

## User

- Thêm nút "Nhập tài khoản" ở màn Quản lý tài khoản: dán từ Excel hoặc chọn file CSV để tạo nhiều tài khoản một lần, kèm tên đăng nhập, mật khẩu, ghi chú và cookie
- Có nút "Tải file mẫu" với một dòng ví dụ cho mỗi loại tài khoản đang có
- Trước khi nhập, app báo dòng lỗi và dòng trùng với tài khoản đã có; nhập xong có bảng tổng kết theo loại và nút xem các tài khoản vừa nhập
- Bấm số cookie ở bảng tài khoản để xem, sửa, nhập, xuất cookie, kể cả khi tab chưa mở
- Hộp sửa loại tài khoản có thêm mục "Nâng cao: cookie nhận dạng", Facebook điền sẵn c_user
- Ở bảng tài khoản, nhấp đúp vào ô sửa được để sửa; nhấp đúp và Enter không còn mở tài khoản, dùng "Đi tới" ở menu chuột phải

## Developer

- Add src/shared/account-import.ts (CSV/TSV parser, row checks, offline duplicate keys, sample CSV, error rows TSV, IPC input checks) and src/main/account-import.ts (in-memory import session holding passwords, dropped on close, lock or after 30 min)
- New IPC channels accountImport:previewText|previewFile|cookies|row|copyErrors|saveSample|discard; preview never carries passwords, cookie values only on request
- Migration 17: account_types.identity_cookie (c_user for Facebook); AccountType.identityCookie, accepted by type create/update
- AccountImportDialog, AccountImportCookiesDialog, identity cookie section in AccountTypeForm, recently imported filter and full CookieDialog from the accounts table (pages=[], onReloadTab)
- useRowTable gains doubleClick 'edit' and optional onOpen; the accounts table no longer opens on Enter or double click
