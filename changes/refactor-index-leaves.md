---
bump: patch
---

## User

## Developer

- Split the leaves of `src/main/index.ts` into `app-window.ts`, `file-dialogs.ts`, `toasts.ts`, `tray-setup.ts`, `updates-setup.ts` and `e2e-env.ts`; events to the UI go through one `appWindow.send`
