# Trang phía sau vẫn hiện khi mở bảng chọn, bảng lọc thanh bên hết trong suốt

Chủ dự án báo 2026-12-27 (bản 0.67.0): "Filter ở thanh bên đang bị trong quá. Không nhìn thấy lựa chọn" và "khi bấm vào chọn tài khoản/proxy/cookie thì vẫn hiện trang đằng sau bình thường. Không được để trắng"; xem ảnh mẫu rồi chọn "trang vẫn chạy" (không chọn ảnh đứng yên). Một PR, bản patch có `release: true`.

## Nguyên nhân

1. `FilterPanel` ở thanh bên thiếu trong danh sách hộp nổi được trả về màu thẻ (`styles.css`), nên lấy `--sidebar-input`, một màu trong suốt.
2. Trang web (WebContentsView) luôn vẽ trên giao diện app. Mở bảng chọn hay hộp thoại thì `TabArea` báo `setTabArea(null)` để ẩn trang, để lại ô trắng.

## Cách làm

- Đưa giao diện app lên trên trang không được: Electron không cho đổi lớp của trang chính trong `BrowserWindow`; làm lại cửa sổ thì đụng tới nút cửa sổ, kéo cửa sổ và lớp khóa.
- Thay vào đó `TabArea` chiếu trực tiếp trang đang xem vào ô trống: `getDisplayMedia`, main trả đúng trang đang xem (`src/main/page-mirror.ts`). Có hình rồi mới ẩn trang thật, nên không nháy trắng. Đo thử: hình đầu sau khoảng 60 ms, 56 hình/giây, trang vẫn chạy bình thường.
- Chỉ trang giao diện chính của app xin được, chỉ được trang đang xem, chỉ có hình. Session của tài khoản không có quyền này. Hình không rời khỏi bộ nhớ của app.
- Không chiếu được, hoặc quá 300 ms chưa có hình: ẩn trang như cũ để bảng chọn vẫn hiện.
- Áp dụng cho mọi bảng và hộp thoại che trang, vì tất cả đi qua `TabArea`.

## Ảnh hưởng MCP

Không tool nào đổi: chỉ là phần hiển thị ở khung app, không có dữ liệu hay thao tác mới. `get_tab_screenshot` vẫn chụp trang thật.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, `src/main/page-mirror.ts` (quyền xem trang), `tabs.ts`, `index.ts`, `App.tsx`, `styles.css` (trên 25 KB), e2e, tài liệu |
| DeepSeek | Task 1: chiếu trang trong `TabArea` |

## Task 1: Chiếu trang trong TabArea

Sửa `src/renderer/src/components/TabArea.tsx`. Đọc và làm xanh `src/renderer/src/components/TabArea.test.tsx`.

- Props: `hidden: boolean`, `pageKey?: string` (đổi khi trang đang xem đổi).
- Luôn vẽ `<video className="page-mirror" muted playsInline aria-hidden="true" tabIndex={-1} />` bên trong `.tab-area` (có `data-testid="page-mirror"`). Chưa có hình thì nó trong suốt, không cần ẩn.
- `hidden=false`: như hiện nay (báo vùng lúc mount và khi `ResizeObserver` báo). Vừa từ `hidden=true` sang: báo vùng ngay, còn hình chiếu giữ thêm `MIRROR_LINGER_MS = 200` rồi mới dừng (trang thật hiện lại rồi mới bỏ hình, để không nháy).
- `hidden=true`:
  - Không có `navigator.mediaDevices?.getDisplayMedia`: gọi `setTabArea(null)` ngay (đồng bộ).
  - Có: dừng hình cũ nếu còn, gọi `getDisplayMedia({ audio: false, video: { width, height, frameRate: 30 } })` với `width`, `height` là cỡ của `.tab-area` nhân `devicePixelRatio`, làm tròn. Có stream thì gán `video.srcObject`, gọi `video.play()` (bỏ qua lỗi), chờ `video.requestVideoFrameCallback` lần đầu rồi mới `setTabArea(null)`.
  - Lỗi, hoặc quá `MIRROR_WAIT_MS = 300` chưa có hình đầu: `setTabArea(null)`. Hình tới muộn vẫn được dùng.
  - Mỗi lần ẩn chỉ gọi `setTabArea(null)` một lần. `pageKey` đổi lúc đang ẩn: chiếu lại trang mới.
- Lượt chiếu đã bỏ (mở lại trang, đổi `pageKey`, unmount) không được gọi `setTabArea(null)` nữa; stream tới muộn của lượt đó phải dừng ngay mọi track.
- Dừng hình: dừng mọi track của stream và đặt `video.srcObject = null`. Hẹn giờ dừng của lượt cũ không được dừng hình của lượt mới.
- Unmount: `setTabArea(null)`, dừng hình ngay, xóa mọi hẹn giờ.
- Lưu ý: `setTabArea(null)` của cleanup hiện nay chạy cả khi chỉ đổi `hidden`; phải bỏ điều đó, nếu không trang bị ẩn trước khi có hình. Dùng ref và effect, không dùng state; không thêm thư viện; không dùng `any`.

## Kết quả

DeepSeek: task 1 chạy 2 lần, 57.250 token (lần đầu hết trần trả lời nên không có file). Claude sửa một lỗi: gỡ `TabArea` trong 200 ms giữ hình thì luồng hình không được dừng (thêm test). E2E `scripts/e2e/trang-phia-sau.mjs`: 6 loại bảng (tài khoản, proxy, cookie, Đăng nhập, Ctrl+K, Cài đặt), đổi tài khoản, đóng mở nhanh, ba theme, cửa sổ nhỏ đều đạt. Hình chiếu lệch màu vài đơn vị so với trang thật (bộ đổi màu của video).

Hỏng sẵn từ trước, giống hệt trên 0.67.0, chưa sửa ở đợt này: `gd2-dot2-pin.mjs`, `hop-cookie.mjs` (tìm chữ theo giao diện cũ), 2 kiểm tra màu viền trong `dau-hieu-ai.mjs` trên Linux.
