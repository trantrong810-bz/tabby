---
bump: patch
release: true
---

## User

- Thử cách mới để Google cho đăng nhập trong tab: ở trang đăng nhập Google, Tabby xưng là trình duyệt Firefox

## Developer

- google-signin.ts (U2): Firefox User-Agent on accounts.google.com, drop Sec-CH-UA* headers, CDP setUserAgentOverride without metadata + script removing navigator.userAgentData, reset on leave even if the debugger is still held
- Popups that open straight on the sign-in page get the override and one reload
