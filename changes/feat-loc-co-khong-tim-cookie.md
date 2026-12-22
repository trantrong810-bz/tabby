---
bump: minor
---

## User

- Bộ lọc ở màn Quản lý tài khoản có thêm 3 nhóm Cookie, Tên đăng nhập, Ghi chú, mỗi nhóm chọn được Có hoặc Không có. Chọn nhiều nhóm thì chỉ hiện tài khoản khớp tất cả.
- Hộp Cookie có ô tìm ở đầu hộp: gõ tới đâu lọc tới đó, tìm theo tên cookie, tên miền và giá trị.
- Xuất cookie theo đúng danh sách đang lọc.

## Developer

- Add `HasFilter` groups (cookies, username, notes) to `filterAccounts` and to the saved accounts view (`has`); old saved views load as empty groups
- Add `filterCookiesByText` in `src/shared/cookies.ts`, used by CookieDialog and by main on export
- `cookies:exportText` and `cookies:exportFile` take a fourth argument `query`, checked by `validateCookieQuery` (at most 4096 characters)
- AccountsScreen counts cookies again when the account list changes; its filter panel is 340 px wide, opens to the right and scrolls in low windows
- `layout-checks.mjs` reports when a floating panel makes the whole window scroll
