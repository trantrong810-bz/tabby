---
bump: minor
---

## User

- Màn Quản lý tài khoản có thêm cột Cookie: cho biết mỗi tài khoản có bao nhiêu cookie của trang chính (ví dụ facebook.com)
- Nút copy cạnh số cookie cho chọn 2 dạng: JSON (dán vào tiện ích Cookie-Editor, EditThisCookie) hoặc một dòng "Cookie: …"
- Nút "Đếm lại cookie" để cập nhật số cookie

## Developer

- `src/main/cookies.ts`: `cookieSiteOf`, `belongsToSite`, `toCookieJson` (Cookie-Editor format), `toCookieHeader`, `createCookieReader` over the account partition; cookie values never reach the renderer
- IPC `accounts:cookieCounts` (typeId → `Record<accountId, count>`) and `accounts:copyCookies` (main writes the clipboard, no PIN and no auto-clear per the owner); new column key `cookies` (shown by default), `RowContext.cookiesFor`
- Written entirely by Claude at the owner's request (no DeepSeek); the `## User` section was written by Claude, not ChatGPT
