---
bump: patch
release: true
---

## User

- Thử sửa lỗi Google báo "This browser or app may not be secure" khi đăng nhập YouTube hoặc Google trong tab: riêng trang đăng nhập Google, Tabby xưng là Google Chrome. Google có thể vẫn chặn vì họ hay đổi cách kiểm tra

## Developer

- New src/main/google-signin.ts (Claude-only): on accounts.google.com, Sec-CH-UA / Sec-CH-UA-Full-Version-List rewritten to Google Chrome brands via session.webRequest.onBeforeSendHeaders, and navigator.userAgentData via CDP Emulation.setUserAgentOverride (attached on did-start-navigation to the sign-in page, detached when the main frame leaves it); also applied to popups. Documented as the only exception to the no-fingerprint-spoofing rule
