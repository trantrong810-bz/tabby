---
bump: minor
---

## User

- Chọn giao diện Hiện đại, Sáng, Tối hoặc theo Windows ở Cài đặt › Chung; bấm là đổi ngay và được nhớ cho lần sau
- Sau khi cập nhật, app dùng giao diện Hiện đại: nền xanh navy, trang web nằm trong khung bo góc, thanh tiêu đề liền với app
- Giao diện Tối cũng làm tối các trang web có sẵn chế độ tối
- Màn chào có hình mới, hàng trong danh sách cao hơn và dễ bấm hơn
- Claude và AI agent có thể đổi giao diện giúp bạn

## Developer

- Add `ThemeController` (settings key `theme`, default `modern`), `theme:get`, `theme:set`, `theme:changed`; `theme:get` works while the app is locked
- Split the CSS tokens into one block per theme (`[data-theme]`), with checks for missing tokens and text contrast
- Hide the title bar (`titleBarOverlay`), round page views and draw the AI border as one frame under the page
- Add MCP tools `get_app_theme` and `set_app_theme` (63 tools)
- Add `scripts/e2e/theme.mjs` and a `THEME` option for the UI audit scripts
