---
bump: minor
---

## User

- Thêm phím tắt như Chrome: Alt + ← và Alt + → để lùi, tiến; F5 hoặc Ctrl+R để tải lại trang; Ctrl+Shift+R để tải lại từ đầu, không dùng bản đã lưu; Alt+Home về trang chủ; Ctrl+1 đến Ctrl+8 chuyển tới tab theo thứ tự, Ctrl+9 tới tab cuối
- Sửa lỗi bấm Ctrl+R khi con trỏ ở thanh bên hoặc ô địa chỉ làm tải lại cả giao diện Tabby

## Developer

- Extend `pageShortcut` and `TabManager.runPageShortcut` with back, forward, home, reload, hard reload and tab 1–8/last; Electron's default Ctrl+R menu role no longer reloads the app shell
- MCP: `reload_tab` takes `ignore_cache`
