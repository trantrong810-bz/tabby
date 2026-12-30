---
bump: patch
---

## User

## Developer

- Add `npm run e2e`: runs 21 real-app scripts in parallel, each with its own X server and network namespace, and a CI job that runs it on every PR
- Repair eight e2e scripts that no longer matched the UI, and take screenshots only when `SHOTS` is set
- Add checks for file size (600 lines, existing larger files may only shrink), runtime import cycles, and both ends of every IPC channel
