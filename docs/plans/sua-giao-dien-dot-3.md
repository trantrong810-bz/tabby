# Sửa giao diện đợt 3 (rà soát bản 0.39.0)

Chủ dự án duyệt 2026-12-22: "làm hết, 5A 6A 9A 15A" (20 mục của hai lần rà soát) và hỏi "làm thế nào để sau này code không gặp lỗi tương tự?". Kết quả rà soát và ảnh trước/sau: `docs/ra-soat-sua-giao-dien-dot-3.md`.

## Cách làm

1. **Rà soát trước** bằng kịch bản đưa vào repo `scripts/e2e/ui-audit-full.mjs` (mọi màn chính, 1280×860 và 900×600, tiếng Việt và tiếng Anh), chạy trên bản 0.39.0 để có ảnh "trước".
2. **Sửa gốc, không vá từng chỗ**: làm component dùng chung rồi chuyển các màn sang dùng nó.
   - `Field.tsx`: ô nhập (nhãn trên, ô dưới, "(không bắt buộc)" chữ thường, gợi ý, lỗi). Thay `<label>chữ<input/></label>` kiểu cũ ở hộp tài khoản, loại tài khoản, cookie.
   - `field-errors.ts` (`collectFieldErrors`): báo mọi ô sai cùng lúc dù hàm kiểm tra dừng ở lỗi đầu.
   - `MenuList.tsx` (`MenuList`, `RowActionsMenu`): menu dùng được bằng phím (focus mục đầu, ↑/↓, Esc đóng, trả focus). Dùng cho menu ⋯ của bảng tài khoản, bảng proxy, thanh bên, menu chuột phải thanh địa chỉ, menu Đăng nhập, Nhập/Xuất, xuất cookie.
   - `account-menu.ts`: một danh sách mục cho menu tài khoản ở thanh bên và bảng (Bật, Đi tới, Sửa, Đóng tab, Bật/Tắt luôn chạy, Xóa).
   - `EmptyState.tsx`: trạng thái trống ở giữa vùng trống (cookie, nhật ký MCP).
3. **Rà soát sau** bằng cùng kịch bản, so cặp ảnh, sửa tiếp lỗi mới lộ ra.

## Chống lỗi lặp lại

- `scripts/checks/ui-patterns.test.ts` (chạy trong `npm test`): chặn `<select>` không có kiểu `.input`, menu tự vẽ `role="menu"`, ô nhập kiểu cũ trong hộp thoại, cột Thao tác ghim, CSS `.xxx-screen form` lọt vào hộp thoại, nút ⋯ tự vẽ. Chạy trên 0.39.0: cả 6 quy tắc đều bắt được lỗi cũ.
- `scripts/e2e/layout-checks.mjs` (chạy trong `ui-audit-full.mjs` ở mỗi ảnh): thanh địa chỉ dưới 200px, phần tử thanh công cụ đè nhau, cửa sổ cuộn ngang, tab trang dưới 110px, vùng cuộn thanh bên đè phần đầu, tên loại bị cắt khi còn chỗ, chữ chờm ra ngoài nút, ô nhập chữ đậm, khoảng trống lạ trong hộp thoại, menu bị hàng khác đè. Chạy trên 0.39.0: bắt được mục 7 và 15.
- Skill `tabby-ui` và `DESIGN.md` ghi các component bắt buộc và bước rà soát trước/sau. Quy ước: sửa xong một lỗi giao diện thì thêm một kiểm tra để lỗi đó không quay lại.

## Ràng buộc

- Lệnh kiểm tra: `npm run lint && npm run typecheck && npm test && npm run build`.
- File chỉ Claude sửa có đụng tới: `src/shared/ipc-contract.ts`, `src/preload/index.ts`, kiểm tra đầu vào trong `src/main/ipc.ts` (`app:setLanguage`, chỉ nhận `vi`/`en`), `src/main/proxy-error-page.ts`.
