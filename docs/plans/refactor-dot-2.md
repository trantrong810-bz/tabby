# Refactor đợt 2: đường ống IPC

Kế hoạch tổng: `docs/plans/refactor.md`. Chủ dự án duyệt 2026-12-30 (chọn "A. Làm đợt 2" trên thẻ hỏi).

**Mục tiêu:** thêm một hàm IPC chỉ còn sửa 3 nơi (hợp đồng ở `src/shared`, handler, chỗ dùng), và không ai còn phải đếm 26 tham số đúng thứ tự.

## PR 1: `refactor/ipc-modules`

- `registerIpc(ipcMain, deps)` nhận một đối tượng `IpcDeps` thay cho 26 tham số.
- `src/main/ipc.ts` chỉ còn cửa vào: kiểm tra người gửi, khóa app, `asUser`, đúng một chỗ. Các nhóm kênh ở `src/main/ipc/<vùng>.ts` chỉ nhận hàm `handle` đã bọc sẵn, không thấy `ipcMain`, nên không đăng ký được kênh nào bỏ qua cửa.
- Kiểu của các phần main mà IPC dùng ở `src/main/ipc/types.ts`.
- Test mới: **mọi** kênh từ chối trang lạ, và từ chối khi app khóa nếu không nằm trong `IPC_WHEN_LOCKED`.

**Xong khi:** 159 handler giống hệt bản cũ (so bằng script đọc cây cú pháp), lint, typecheck, test, e2e xanh.

## PR 2: `refactor/preload-table`

- `src/shared/ipc-api.ts`: bảng `tên hàm → kênh` cho hàm gọi và cho sự kiện `on…`; TypeScript báo lỗi nếu thiếu hoặc thừa hàm so với `AppApi`.
- Preload dựng `window.api` từ hai bảng đó, vẫn chỉ gọi được các kênh cố định trong bảng.
- `createMockApi` có giá trị mặc định cho mọi hàm trong bảng; chỉ còn viết các hàm trả dữ liệu khác `undefined`.

**Xong khi:** có test chạy preload thật với `electron` giả: mỗi hàm gọi đúng kênh với đúng đối số.

## Chia việc

Phiên chính làm hết: đây là file bảo mật (người gửi, khóa app, kiểm tra đầu vào), chỉ Claude được sửa. Dời code bằng script để không chép tay. Một subagent review mỗi PR.

## Ảnh hưởng MCP

Không đổi tool nào: MCP không đi qua IPC, và chỉ dời code.
