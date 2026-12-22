# Xuất tài khoản ra CSV

Chủ dự án yêu cầu 2026-12-22 ("ở trang quản lý tài khoản, thêm tính năng export tài khoản"), chọn mọi phương án đề xuất ("Làm theo đề xuất", tức 1A 2A 3A 4A 5A). Bản chốt ở `docs/quyet-dinh.md` (dòng 2026-12-22 "Xuất tài khoản").

## Thiết kế

**File xuất** dùng đúng khuôn file nhập (`docs/plans/nhap-tai-khoan.md`), để nhập lại được ngay: CSV, có BOM, phân cách dấu phẩy, 7 cột theo thứ tự Stt · Tên hiển thị · Loại · Tên đăng nhập · Mật khẩu · Ghi chú · Cookies (JSON kiểu Cookie-Editor). Dòng đầu là tiêu đề của file mẫu (`IMPORT_HEADERS`) theo ngôn ngữ app. Stt đánh 1, 2, 3… theo thứ tự đang hiện trên bảng. Không có cột 2FA (5A).

- **Xuất những tài khoản nào** (2A): các hàng đang chọn và đang hiện; chưa chọn hàng nào thì mọi tài khoản đang hiện theo bộ lọc. Không xuất tài khoản trong Thùng rác.
- **Mật khẩu** (3A): chữ thường. Dùng PIN thì phải nhập PIN (sai tính như mở khóa sai, cùng thời gian chờ); không dùng PIN thì chỉ hộp xác nhận, như xuất proxy.
- **Cookie** (4A): cookie của tên miền trang chủ loại và tên miền con (như cột Cookie ở bảng), JSON một dòng. Cookie mà file nhập sẽ không nhận (sai định dạng) bị bỏ và được đếm. Tài khoản có hơn 5000 cookie hoặc hơn 2 MB thì để trống ô Cookies (file nhập sẽ báo dòng đó lỗi) và được đếm, báo sau khi lưu.
- **Chỗ bấm**: nút "Xuất tài khoản" ngay sau "Nhập tài khoản"; mục "Xuất ra CSV" trong menu chuột phải của bảng (tác dụng lên các hàng đang chọn). Menu chuột phải ở thanh bên không có mục này.
- Lưu xong hiện thông báo "Đã xuất N tài khoản", kèm số cookie hay tài khoản bị bỏ cookie nếu có.

**Bảo mật** (như nhập tài khoản và xuất proxy): main đọc dữ liệu, kiểm tra PIN, dựng file và ghi qua hộp lưu file của Windows (quyền file 0600). Giao diện chỉ gửi danh sách ID và PIN, không bao giờ nhận mật khẩu hay giá trị cookie. Không ghi log giá trị. MCP không có tool mới. App đang khóa thì IPC bị chặn như mọi IPC dữ liệu.

**Giới hạn đã biết**: tài khoản không có mật khẩu và không có cookie thì file nhập sẽ báo "thiếu thông tin đăng nhập" ở dòng đó (quy tắc của file nhập). Ô bắt đầu bằng `=`, `+`, `-`, `@` không được thêm dấu `'` (để nhập lại không đổi dữ liệu), nên mở file bằng Excel thì Excel có thể hiểu là công thức.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Toàn bộ: dựng file (`src/shared/account-export.ts`), phần main (`src/main/account-export.ts`), kiểu, IPC, preload, nối dây `src/main/index.ts`, hộp xuất, nút và menu ở `AccountsScreen.tsx`, i18n, test, tài liệu, phát hành |
| DeepSeek | Không có việc. Chủ dự án chọn ở channel tabby2: "1B" (Claude tự viết code, commit ghi `DeepSeek: skip owner: 1B`) |

## Kiểm tra

- `src/shared/account-export.test.ts`: file xuất đọc lại bằng `parseImportRows` ra đúng từng ô (tên, loại, tên đăng nhập, mật khẩu có dấu phẩy/ngoặc kép/xuống dòng, ghi chú nhiều dòng, cookie); bỏ cookie sai; để trống cookie quá nhiều; kiểm tra danh sách ID.
- `src/main/account-export.test.ts`: sai PIN không mở hộp lưu; giữ thứ tự ID; bỏ tài khoản không còn; hủy hộp lưu.
- `src/main/ipc.test.ts`: kiểm tra đầu vào.
- `AccountsScreen.export.test.tsx`: nút xuất gửi hàng đang chọn hoặc mọi hàng đang hiện, có PIN và không PIN, mục menu chuột phải.
- `npm run lint && npm run typecheck && npm test && npm run build`, `npm run deepseek:check`.
