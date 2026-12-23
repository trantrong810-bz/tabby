---
bump: minor
---

## User

- Bấm nút toàn màn hình trong trang web (YouTube, Facebook và mọi trang khác) thì trang phủ kín cả màn hình, không còn thanh bên và thanh địa chỉ; bấm Esc để về như cũ
- Đang xem toàn màn hình mà chuyển tài khoản, bấm Ctrl+K hoặc Ctrl+L thì app tự thoát toàn màn hình
- Trang đang chạy nền không tự chiếm màn hình được

## Developer

- `FullScreen` (`src/main/full-screen.ts`) tracks the page in HTML full screen; `TabManager` gives its view the whole content area and makes it leave once it is no longer on screen
- `setupAccountSession` takes `canGoFullScreen`: tab pages that are not on screen are denied the `fullscreen` permission, popups keep it
- `TabHost` gains `fullArea` and `exitFullScreen`; the lock overlay and the full screen page follow `contentView` `bounds-changed` instead of the window `resize` event
- e2e `scripts/e2e/trang-toan-man-hinh.mjs` (needs a window manager on Linux)
