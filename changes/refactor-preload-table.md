---
bump: patch
---

## User

## Developer

- Build `window.api` from the two tables in `src/shared/ipc-api.ts`, checked against `AppApi` by TypeScript, and test the preload with a fake `electron`
- `createMockApi` gives every function a default, so a new IPC function no longer needs a line there
