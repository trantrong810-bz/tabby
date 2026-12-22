---
bump: minor
---

## User

- Thêm nút "Xuất tài khoản" ở màn Quản lý tài khoản và mục "Xuất ra CSV" khi bấm chuột phải vào tài khoản. File CSV có cùng 7 cột với file nhập, nên nhập lại được ngay.
- Xuất các tài khoản đang chọn, hoặc mọi tài khoản đang hiện khi chưa chọn tài khoản nào. File có mật khẩu và cookie đăng nhập, nên app hỏi mã PIN trước khi lưu (không dùng PIN thì chỉ hỏi xác nhận).

## Developer

- Add `accounts:exportFile` IPC: main verifies the PIN, builds the CSV with `buildAccountExportCsv` (`src/shared/account-export.ts`, import layout) and writes it via a save dialog with mode 0600
- Add `src/main/account-export.ts`; cookies are the home-site cookies, filtered through `validateCookieRecord` so the file re-imports cleanly
- Add `AccountExportDialog`, the toolbar button and the table context-menu item (`onExport` in `accountMenuItems`)
- Round-trip tests: exported files parse back with `parseImportRows`
