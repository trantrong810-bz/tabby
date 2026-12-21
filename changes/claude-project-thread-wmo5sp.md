---
bump: patch
release: true
---

## User

- Sửa lỗi bản 0.32.0 không mở được trên một số máy (báo "no such column: mcp_page_control")

## Developer

- Add `ensureColumns` in `src/main/db.ts`, run after `migrate` on every open: adds `account_types.mcp_page_control` when missing. The owner's DB was at user_version 10 from a local build of `feat/ql-tai-khoan-4` (its migration 10 = `muse_usage`), so main's migration 10 was skipped
- PR #54 must renumber its migration to 11 and use `CREATE TABLE IF NOT EXISTS` (noted in `docs/to-do.md`)
