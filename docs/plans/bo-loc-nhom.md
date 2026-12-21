# Bộ lọc theo nhóm, màn Quản lý tài khoản một bảng

Ngày: 2026-12-21 · Anh Trọng duyệt lúc 10:39 ("OK L2"). Claude làm hết (A2).

## Yêu cầu (lời anh)
- "Tất cả các filter mà > 1 category thì phải: chia category, mỗi category gồm các chip lựa chọn. Chip có 2 trạng thái là được chọn/không được chọn."
- "Bộ lọc ở quản lý tài khoản cũng cần có category "Loại tài khoản". Không phân tab riêng nữa."
- "số cookie đọc cho mọi loại tài khoản"
- "Cột hiển thị sẽ là hợp của tất cả các loại tài khoản. Loại nào không có cột đó thì ô của nó sẽ hiện kiểu trạng thái "không có"."
- "ở màn quản lý tài khoản phải lưu trạng thái làm việc" (L2: nhớ cả khi tắt app, trừ dòng đang chọn)
- "Khi ấn vào tài khoản ở thanh bên tương đương với việc "mở" và "đi tới""
- Giữ hàng chip đang lọc dưới ô tìm (R2). Đề xuất E1 cột "Loại" bật sẵn, E2 một bộ cột chung, E3 mở từ thanh bên thì chọn sẵn chip loại.

## Task
1. `src/shared/account-columns.ts`: thêm cột `type`; `columnAppliesTo(key, typeId)` (hiện mọi cột áp dụng cho mọi loại; cột riêng của một loại thêm sau); `DEFAULT_ACCOUNT_COLUMNS` có `type`. Test.
2. `src/main/account-columns.ts`: lưu một bộ cột chung (khóa `accountColumns`). IPC `accountColumns:get/set` bỏ tham số loại (contract, preload, ipc.ts, index.ts). Test.
3. `src/renderer/src/accounts-table.ts`: `filterAccounts` nhận thêm tập loại; `RowContext` có `typeNameFor`, `appliesTo`; ô không áp dụng xếp cuối. Test.
4. `src/renderer/src/accounts-view-state.ts`: đọc/ghi trạng thái màn (chữ tìm, chip trạng thái, chip loại, sắp xếp, vị trí cuộn) vào localStorage, kiểm tra dữ liệu hỏng; dòng đang chọn giữ trong bộ nhớ khi app chạy. Test.
5. `FilterPanel.tsx`: bảng lọc theo nhóm, mỗi nhóm có tiêu đề và hàng chip `aria-pressed`. Test.
6. Thanh bên dùng FilterPanel (Trạng thái, Loại tài khoản). Sửa test.
7. AccountsScreen: bỏ tab loại, một bảng, FilterPanel 2 nhóm, cookie đọc mọi loại, lưu/khôi phục trạng thái, cột Loại, ô "Không có". AccountsTable: cuộn tới vị trí đã lưu, báo vị trí cuộn. BulkEditDialog: loại hiện tại có thể không xác định. Sửa test.
8. App: bấm tài khoản ở thanh bên thì đóng màn quản lý. Test.
9. i18n vi/en, CSS, `docs/quyet-dinh.md`, fragment, phát hành.

Kiểm tra: `npm run lint && npm run typecheck && npm test && npm run build`.
