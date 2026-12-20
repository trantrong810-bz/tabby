---
bump: minor
---

## User

- Khi khóa app tạm thời, app vẫn hiện và vẫn chạy phía sau hộp nhập mã PIN, chỉ phủ một lớp tối nhẹ, không làm mờ nữa
- Trong lúc khóa không bấm, cuộn hay gõ được vào app cho tới khi nhập đúng mã PIN; vẫn kéo, đổi cỡ, thu nhỏ cửa sổ được

## Developer

- `LockOverlay` (`src/main/lock-overlay.ts`): a transparent `WebContentsView` loading the renderer at `#lock`, added on top of the window on lock (above tab views, re-raised when a tab view is added while locked), follows window size, keeps focus while the window is focused; removed on unlock
- Renderer: `LockOverlayApp` renders the shared `LockScreen` over `.lock-dim`; `App` keeps the unlocked UI in the `pin` state and only shows the full lock screen for `setup`/`locked`
- Blur kept behind `BLUR_BEHIND_LOCK = false` (`src/shared/lock-options.ts`); `LockSnapshotStore` and `LockBackdrop` unchanged
- e2e `gd2-dot1-vault` and `gd2-dot2-pin` find the lock overlay page (`lockOverlayPage`, `overlayOnTop`, `waitUnlocked` in helpers); not run on Windows yet
- Written by Claude; the `## User` section was written by Claude, not ChatGPT
