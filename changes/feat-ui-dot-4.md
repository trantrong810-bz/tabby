---
bump: minor
---

## User

- Mỗi tài khoản giờ mở được nhiều trang cùng lúc: bấm link mở tab mới thì trang đó hiện thành một tab ngay trên thanh địa chỉ, vẫn đúng tài khoản đang đăng nhập, không bật cửa sổ riêng
- Nút + cạnh dải tab mở thêm trang chủ của tài khoản; nút x trên từng tab đóng trang đó
- Trang chủ luôn ở tab đầu, không đóng được, và ô địa chỉ của trang chủ không sửa được; các trang khác vẫn gõ địa chỉ như thường
- Mỗi tài khoản mở tối đa 10 trang; khi đủ 10, link mới mở ngay trong trang đang xem
- Cửa sổ đăng nhập nhỏ (như "Đăng nhập bằng Google") vẫn mở như trước

## Developer

- `TabState.pages` (home page first, `home: true`) and `activePageId`; `url/title/loading/canGoBack/canGoForward` of `TabState` mirror the active page, so MCP, RAM metrics and sleep/discard stay per account
- `setWindowOpenHandler`: `foreground-tab`/`background-tab` dispositions (target=_blank, unsized `window.open`) become pages in the same partition (background-tab does not switch); `new-window` (sized popups, OAuth) stays a child window; child popups opening new-tab links also add pages
- Max 10 pages per account; beyond that the link loads in the active page
- Sleep freezes all pages; discard closes all pages but keeps their URLs, the active page reloads on reopen and others load when activated
- New IPC `tabs:openHomePage`, `tabs:activatePage`, `tabs:closePage` (closing the home page is rejected)
- `PageStrip.tsx` body and the read-only home address in `AddressBar.tsx` written by DeepSeek (`deepseek-flash` via `scripts/ds-task.mjs`, 1 call); main, IPC, types, CSS, i18n, App wiring and tests by Claude
- New real-app check `scripts/e2e/ui-dot-4-pages.mjs` (22 checks); screenshots in `docs/screenshots/ui-dot-4/`
- The `## User` section of this release was written by Claude, not ChatGPT
- Review note: with 10 pages the last tab is clipped at the right edge of the strip
