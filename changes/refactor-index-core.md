---
bump: patch
---

## User

## Developer

- Split the core of `src/main/index.ts` (1,398 to 470 lines) into one file per concern: window and overlays (`app-shell.ts`), lock and vault, sessions and cookies, blank browsers, proxies, tabs, tab sleep, downloads, account files and MCP, with tests; `index.ts` keeps only the wiring, start order and shutdown order
