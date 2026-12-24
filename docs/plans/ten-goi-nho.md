# Đổi "Tên" / "Tên hiển thị" của tài khoản thành "Tên gợi nhớ"

Chủ dự án giao ngày 2026-12-24: "Sửa cột "tên" trong "quản lý tài khoản" thành "tên gợi ý". update tên này trong code luôn", rồi sửa lại: "Anh nhầm nhé. Tên thành “tên gợi nhớ”". Một PR, bản minor.

## Phạm vi

- Giao diện: cột ở Quản lý tài khoản, ô trong hộp Thêm/Sửa, hộp Nhập và Xuất tài khoản, file CSV mẫu đều ghi **Tên gợi nhớ** (tiếng Anh: Nickname). File CSV cũ có tiêu đề "Tên hiển thị" vẫn nhập được vì cột đọc theo thứ tự.
- Code: `Account.label` → `nickname` ở mọi kiểu, IPC, khóa cột, khóa i18n. MCP: tham số và kết quả `label` → `nickname`.
- Giữ nguyên cột `label` trong SQLite: người dùng không thấy, đổi thì bản cũ không mở được dữ liệu. `repository.ts` ghép hai tên.
- Lựa chọn đã lưu trên máy (cột hiện, sắp xếp, độ rộng) còn ghi khóa cũ `label`: đọc vào thành `nickname`, không mất lựa chọn.
- Tên của loại tài khoản, proxy và `accountDisplayName` (`#ID (tên gợi nhớ) - tên đăng nhập`) không đổi.

## Ảnh hưởng MCP

`create_account`, `update_account` nhận `nickname` thay `label`; mọi kết quả về tài khoản trả `nickname`; mô tả `search_accounts`, `update_account` đổi chữ. Không thêm tool.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, đổi tên bằng TypeScript language service, file chỉ Claude được sửa, i18n, e2e |
| DeepSeek | Task 1: đọc khóa cột cũ đã lưu |

## Task 1: Đọc khóa cột cũ đã lưu

Sửa `src/main/account-columns.ts` và `src/renderer/src/accounts-view-state.ts`. Đọc: `src/shared/account-columns.ts`. Test: `src/main/account-columns.test.ts`, `src/renderer/src/accounts-view-state.test.ts`.

- `savedColumnKey(v)` ở `src/shared/account-columns.ts` đã có sẵn: trả khóa cột hiện tại cho dữ liệu đã lưu (khóa cũ `label` thành `nickname`), `null` nếu khóa lạ.
- Dùng nó thay `isAccountColumnKey` ở ba chỗ đọc dữ liệu đã lưu: `readAccountColumns`, `parseSort`, `loadColumnWidths`. Bỏ import không còn dùng.
- `loadColumnWidths`: có cả khóa cũ và khóa mới thì lấy giá trị của khóa mới.
- Không đổi hành vi khác, giữ nguyên các chú thích đang có.
