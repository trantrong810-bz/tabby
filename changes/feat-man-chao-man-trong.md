---
bump: minor
---

## User

- Khi không mở tài khoản nào, Tabby luôn hiện màn chào với hình minh họa và 3 bước bắt đầu, không chỉ ở lần mở app đầu tiên
- Màn chào cho biết chưa mở tài khoản nào, hoặc đang có bao nhiêu tài khoản chạy nền

## Developer

- IntroScreen takes backgroundCount and replaces both empty states of the main area; drop intro.ts and the tabby.introSeen key
- Shrink the intro art below 700 px height; add a layout check for the intro and a background-only step to ui-audit-full.mjs
