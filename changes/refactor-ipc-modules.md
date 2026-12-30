---
bump: patch
---

## User

## Developer

- `registerIpc` takes one `IpcDeps` object instead of 26 positional arguments, and the 159 handlers moved unchanged into `src/main/ipc/`
- Test that every channel refuses foreign pages, and refuses calls while the app is locked unless it is listed in `IPC_WHEN_LOCKED`
