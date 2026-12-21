# Cookie trên tab tài khoản, ô #ID, icon cột Loại, tiêu đề cột

Ngày: 2026-12-21 · Anh Trọng duyệt 11:32 ("OK K1 N1 W1"). Claude làm hết (A2).

## Yêu cầu (lời anh)
- "cho phép edit/import/export cookie ngay trên tab của tài khoản"
- "Ở tab tài khoản, phần hiển thị tên tài khoản chỉ cần hiện ID(vd: #2), hover vào thì vẫn hiện đầy đủ như hiện tại"
- "Ở cột "Loại" ở "quản lý tài khoản", hiện cả icon loại đó như ở thanh bên."
- "ở header cột của "quản lý tài khoản", click vào ô cột đó cần có tác dụng như click vào chữ của cột đó, có thể resize cột bằng chuột kéo thả"
- K1: bảng mọi cookie của tài khoản, ô lọc tên miền, mặc định lọc theo trang đang xem.
- N1: nhập/xuất JSON (Cookie-Editor) và Netscape cookies.txt; xuất thêm header; qua file hoặc clipboard.
- W1: nhớ độ rộng cột cả khi tắt app; nhấp đúp mép cột về mặc định.

## Task
1. AddressBar: ô tài khoản hiện `#id`, `title` là tên đầy đủ. Test.
2. AccountsTable: cột Loại có TypeIcon; bấm cả ô tiêu đề để sắp xếp; tay nắm kéo mép phải đổi độ rộng, nhấp đúp về mặc định; độ rộng lưu localStorage `tabby.accountsColumnWidths.v1` (min 48px, max 800px). Test.
3. `src/shared/cookies.ts` (chỉ Claude sửa): kiểu `CookieRecord`, `validateCookieRecord`, `parseCookieImport` (JSON Cookie-Editor hoặc Netscape, tự nhận dạng), `toNetscape`, `toCookieJson`, `toCookieHeader`, `cookieSiteOf`, `belongsToSite`. Test.
4. `src/main/cookies.ts`: `createCookieEditor` (list/set/remove/import/export) trên phiên của tài khoản; IPC `cookies:list|set|remove|importText|importFile|exportText|exportFile` kiểm tra đầu vào; preload; MCP không có tool cookie. Test.
5. `CookieDialog.tsx` (Dialog 3 phần): ô lọc tên miền, bảng, sửa/thêm/xóa, nhập (dán hoặc chọn file), xuất (chép JSON/Netscape/header, lưu file). Nút Cookie trên thanh địa chỉ. Test.
6. i18n, CSS, `docs/quyet-dinh.md`, fragment, phát hành.
