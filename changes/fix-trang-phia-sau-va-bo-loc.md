---
bump: patch
release: true
---

## User

- Mở bảng chọn tài khoản, proxy, cookie hay hộp thoại bất kỳ, trang web phía sau vẫn hiện và chạy tiếp, không còn bị trắng
- Bảng lọc ở thanh bên có nền đặc, đọc rõ mọi lựa chọn ở cả ba giao diện

## Developer

- `TabArea` mirrors the active page through `getDisplayMedia` while a popup or dialog covers it; the page view is hidden once the first frame is drawn (300 ms fallback)
- New `src/main/page-mirror.ts` answers the display media request: main shell frame only, active page only, video only
- `.filter-panel` joins the popups that get card colours on the gradient; a style check guards the lists
- New e2e `scripts/e2e/trang-phia-sau.mjs`
