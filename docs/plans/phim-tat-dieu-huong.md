# Phím tắt lùi, tiến, tải lại, trang chủ, chọn tab (đợt 2)

Chủ dự án báo 2026-12-26: "Tại sao các phím tắt đều không dùng được? Ví dụ như nút Alt + left/right", rồi "làm đi" với đề xuất dưới đây. Tiếp theo `docs/plans/phim-tat-chrome.md`. Một PR, bản minor. Không đổi giao diện.

## Nguyên nhân

Electron chỉ có lõi hiển thị trang, không có phím tắt của Chrome: phím nào app không tự làm thì không có. Riêng Ctrl+R có sẵn trong menu mặc định của Electron, nhưng khi con trỏ ở khung app thì nó tải lại **cả giao diện Tabby** thay vì trang web.

## Phạm vi

| Phím | Việc |
|---|---|
| Alt+←, Alt+→ | Lùi, tiến. Không còn trang để lùi, tiến thì không làm gì |
| F5, Ctrl+R | Tải lại tab đang xem |
| Ctrl+Shift+R, Ctrl+F5, Shift+F5 | Tải lại, bỏ qua bộ nhớ đệm |
| Alt+Home | Về trang chủ của loại, ngay trong tab đang xem |
| Ctrl+1 đến Ctrl+8, Ctrl+9 | Tới tab thứ 1 đến 8, tab cuối |

- Tác dụng ở cả trang web lẫn khung app, kể cả đang gõ ở ô địa chỉ. Đang mở hộp thoại, màn quản lý hoặc app đang khóa: không làm gì (Ctrl+R cũng không tải lại giao diện nữa).
- Ctrl+0 vẫn là zoom 100%.
- Bắt trước trang như Ctrl+T, nên trang web không dùng riêng được các phím này (Chrome cho trang dùng trước; chọn cách chắc chắn chạy ở mọi trang).

## Ảnh hưởng MCP

- `reload_tab` thêm `ignore_cache`. Không thêm tool: lùi, tiến, chuyển tab, tới địa chỉ đã có `go_back`, `go_forward`, `switch_page`, `navigate_tab`.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, `src/shared`, MCP, `tabs.ts` (trên 25 KB), e2e, tài liệu |
| DeepSeek | Task 1: nhận phím |

## Task 1: Nhận phím điều hướng

Sửa `src/main/shortcuts.ts`: mở rộng `pageShortcut`, giữ nguyên hai hàm khác, `ShortcutInput` và các phím `pageShortcut` đang nhận. `PageShortcut` ở `src/shared/ipc-contract.ts` đã có đủ tên. Test: `src/main/shortcuts.test.ts`.

- Chỉ `keyDown`; so `key` không phân biệt hoa thường.
- Alt, không kèm Ctrl, Cmd, Shift: `ArrowLeft` → `goBack`, `ArrowRight` → `goForward`, `Home` → `goHome`. Mọi tổ hợp Alt khác → null.
- `F5` trơn → `reload`; `F5` kèm Ctrl hoặc Shift → `hardReload`.
- Ctrl hoặc Cmd với `r` → `reload`, thêm Shift → `hardReload`.
- Ctrl hoặc Cmd, không Shift, với chữ số 1–8 → `page1`…`page8`, số 9 → `lastPage`. Chữ số là `key` nếu `key` là một ký tự `1`–`9`; không phải thì lấy từ `code` dạng `Digit1`…`Digit9` (bàn phím Việt gõ hàng số ra chữ khác). Không lấy từ `Numpad…`: tắt Num Lock thì đó là phím mũi tên.
- Không dùng `any`; trả đúng kiểu `PageShortcut` (kiểu mẫu `page${1..8}` thu hẹp bằng bảng hoặc `PAGE_SHORTCUTS`, không ép kiểu bừa). Viết gọn, chú thích tiếng Việt cập nhật đủ phím mới.

## Kết quả

DeepSeek: task 1 chạy 3 lần, 18.578 token, 3/3 lần chưa qua kiểm tra vì một lỗi kiểu (`match[1]` có thể là `undefined`); Claude sửa đúng dòng đó, phần còn lại là code của DeepSeek. E2E `scripts/e2e/phim-tat-chrome.mjs` bấm phím thật từ trang web và từ ô địa chỉ: 49/49.
