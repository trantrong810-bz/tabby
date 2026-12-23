# Trang web xem toàn màn hình

Chủ dự án hỏi 2026-12-23: "làm thế nào để khi youtube mở fullscreen thì xem full màn hình?", rồi "Các trang khác full màn thì sao?". Làm chung cho **mọi trang web**, không riêng YouTube.

## Hiện trạng (chạy thử Electron 45.8.1)

Trang gọi toàn màn hình thì Electron tự phóng cửa sổ, nhưng `WebContentsView` của tab giữ nguyên vùng cũ, nên thanh bên và thanh địa chỉ vẫn còn. Đóng view lúc đang toàn màn hình thì cửa sổ kẹt ở toàn màn hình. Esc, thoát từ trang và tải lại trang thì Electron tự thu cửa sổ và phát `leave-html-full-screen`.

## Thiết kế

- Trang đang xem vào toàn màn hình: view của nó chiếm hết vùng nội dung cửa sổ, đi theo khi cửa sổ đổi cỡ. Thoát thì về đúng vùng cũ.
- Hễ trang đó thôi hiện (đổi tab, đổi trình duyệt, mở hộp thoại, sang màn khác) thì thoát toàn màn hình. Ctrl+K, Ctrl+L cũng thoát để thấy ô tìm và ô địa chỉ. Đóng tab thì thu cửa sổ.
- Trang không hiện trên màn hình (tab nền, đang có hộp thoại) bị **từ chối quyền** toàn màn hình, nên không tự chiếm màn hình được. Popup là cửa sổ riêng, vẫn được phép.
- Khóa app: lớp khóa phủ cả màn hình như thường, mở khóa thì xem tiếp.
- Ra lệnh thoát trong isolated world, để trang ghi đè `document.exitFullscreen` cũng không chặn được.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test; `partitions.ts` (quyền), `tabs.ts`, `index.ts` (file chỉ Claude sửa hoặc trên 25 KB); e2e, ảnh, tài liệu, phát hành |
| DeepSeek | Task 1: `full-screen.ts` |

## Task 1: Theo dõi trang đang toàn màn hình

Sửa `src/main/full-screen.ts` (chỉ file này). Test: `src/main/full-screen.test.ts`.

Khung lớp và chú thích đã có, giữ nguyên chữ ký; thay các thân hàm rỗng, đổi tên tham số bỏ dấu `_`. Không import gì thêm, không dùng `any`.

- Giữ một biến `view: V | null`, `current` trả nó.
- `entered(view, shown)`: `view !== shown` thì chỉ gọi `exitPage(view)`, không đổi `current`. Bằng nhau thì `current` thành `view`; trước đó đang là view khác thì gọi `exitPage` cho view cũ. Gọi lại với chính `current` thì không gọi gì.
- `left(view)`: đúng là `current` thì về null và trả `true`; không thì trả `false`.
- `keepOnly(shown)`: có `current` và khác `shown` thì đặt về null **trước**, rồi gọi `exitPage(view cũ)`.
- `closed(view)`: đúng là `current` thì đặt về null rồi gọi `exitWindow()`; không gọi `exitPage` (trang đang bị hủy).
