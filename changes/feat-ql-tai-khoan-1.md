---
bump: minor
---

## User

- Thêm cột icon bên trái: trên cùng là nút Quản lý tài khoản; dưới cùng là Thùng rác, Khóa app, Tải về, Cài đặt (chuyển từ chân thanh bên lên)
- Màn Quản lý tài khoản: bảng tài khoản theo từng loại, lọc theo tên và trạng thái, bấm tiêu đề cột để sắp xếp
- Chọn cột muốn xem và thứ tự cột, app nhớ riêng cho từng loại
- Chọn nhiều tài khoản để mở tab, đóng tab, xóa, hoặc sửa một lần: thêm/bớt nhãn, thay ghi chú, bật/tắt luôn chạy, thời gian ngủ/đóng tab, chuyển sang loại khác
- Menu ⋯ của loại tài khoản ở thanh bên có "Quản lý tài khoản" để mở thẳng loại đó

## Developer

- `Repository.updateAccounts(ids, BulkAccountPatch)` in one transaction (skips deleted ids, `NotFoundError` with no change for an unknown `typeId`, moved accounts go to the end of the new type); IPC `accounts:updateMany` returns a count and calls `lifecycle.accountChanged` per account
- Table columns per type in `settings` key `accountColumns.<typeId>` (`src/main/account-columns.ts`, IPC `accountColumns:get/set`); unknown keys dropped, defaults in `src/shared/account-columns.ts`
- New renderer pieces: `accounts-table.ts` (filter, sort, range select), `AccountsTable` (virtualized, 36 px rows), `ColumnPicker`, `BulkEditDialog`, `AccountsScreen`, `ActivityBar` (`MAX_ICONS_PER_GROUP = 5`); sidebar footer keeps only the RAM line
- e2e `gd2-dot3-trash` and `gd2-dot6-downloads` click the feature column instead of the sidebar footer (not run on Windows yet)
- Written entirely by Claude at the owner's request (no DeepSeek); the `## User` section was written by Claude, not ChatGPT
