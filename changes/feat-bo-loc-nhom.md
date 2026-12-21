---
bump: minor
---

## User

- Bộ lọc có nhiều nhóm (thanh bên, Quản lý tài khoản) chia theo nhóm Trạng thái và Loại tài khoản; mỗi nhóm là hàng chip bấm để chọn / bỏ chọn
- Màn Quản lý tài khoản bỏ các tab loại: mọi tài khoản trong một bảng, lọc theo loại bằng chip; có cột "Loại"
- Số cookie đọc cho mọi tài khoản; cột hiện là cột của mọi loại, ô của loại không có cột đó hiện "Không có"
- Lựa chọn cột là một bộ chung cho cả bảng (lựa chọn riêng từng loại trước đây không dùng nữa)
- Màn Quản lý tài khoản nhớ chữ đang tìm, chip đang chọn, cách sắp xếp và vị trí cuộn, cả khi tắt mở lại app; dòng đang chọn được nhớ trong lúc app chạy
- Mở màn từ nút quản lý một loại ở thanh bên thì chip loại đó được chọn sẵn
- Bấm một tài khoản ở thanh bên khi đang ở màn Quản lý tài khoản thì rời màn đó và chuyển sang tài khoản

## Developer

- New FilterPanel component: groups with a title and aria-pressed chips; used by Sidebar and AccountsScreen
- accountColumns:get/set no longer take a typeId; one settings key `accountColumns` (old `accountColumns.<id>` keys ignored)
- New column key `type`; columnAppliesTo(key, typeId) decides the "Không có" cell (all columns apply to all types for now)
- filterAccounts takes a set of type ids; RowContext gains typeNameFor and appliesTo
- accounts-view-state: work state in localStorage key `tabby.accountsView.v1`, selection in memory only
