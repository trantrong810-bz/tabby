---
bump: minor
---

## User

- Bấm Ctrl+F để tìm chữ trong trang; Enter tới chỗ sau, Shift+Enter về chỗ trước, Esc để đóng
- Dùng phím tắt tab như Chrome: Ctrl+T mở tab mới, Ctrl+W đóng tab, Ctrl+Tab chuyển tab, Ctrl+Shift+T mở lại tab vừa đóng
- Bấm Ctrl+W không còn làm tắt cả Tabby
- Chữ bạn đang gõ ở ô địa chỉ không còn bị mất khi trang tải xong
- Claude và AI agent có thể mở lại tab vừa đóng

## Developer

- Add `pageShortcut`, `ClosedPages`, `PageFinder` and `TabManager.runPageShortcut` / `reopenPage`; IPC `tabs:pageShortcut`, `find:start`, `find:stop`, `find:result`
- Catch tab shortcuts with `before-input-event` in every page of the window, so Ctrl+W no longer reaches the default Electron menu; Ctrl+F is a hidden menu item so pages with their own search get it first
- Add the `FindBar` component and keep typed text in `AddressBar` when the loading page changes its address
- Add MCP tool `reopen_closed_page` (64 tools)
- Add `scripts/e2e/phim-tat-chrome.mjs`, which presses real keys with xdotool
