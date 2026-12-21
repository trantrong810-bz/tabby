---
bump: minor
---

## User

- Nút Cookie trên thanh địa chỉ của tài khoản: xem mọi cookie của tài khoản, lọc theo tên miền (mặc định trang đang xem), thêm, sửa, xóa
- Nhập cookie bằng cách dán hoặc chọn file: JSON của tiện ích Cookie-Editor / EditThisCookie, hoặc file cookies.txt dạng Netscape
- Xuất cookie đang lọc: chép JSON, cookies.txt hoặc dạng header; lưu file JSON hoặc cookies.txt
- Ô tài khoản trên thanh địa chỉ chỉ hiện mã (ví dụ #2), rê chuột hiện tên đầy đủ
- Cột "Loại" ở Quản lý tài khoản có icon loại như thanh bên
- Bấm chỗ nào trong ô tiêu đề cột cũng sắp xếp; kéo mép phải để đổi độ rộng cột (được nhớ), nhấp đúp mép để về mặc định

## Developer

- shared/cookies.ts: CookieRecord validation, JSON / Netscape import parser (max 5000 cookies, 2 MB), Netscape export; cookieSiteOf/belongsToSite/toCookieJson/toCookieHeader moved here
- main/cookies.ts: createCookieEditor (list/save/remove/importRecords/exportText) on the account partition
- New IPC: cookies:list|save|remove|importText|importFile|exportText|exportFile, all inputs validated; MCP still has no cookie tool
- Column widths in localStorage `tabby.accountsColumnWidths.v1` (48–800 px)
