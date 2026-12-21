---
bump: minor
---

## User

- Bấm chuột giữa vào một trang phụ trên dải trang để đóng trang đó (trang chủ không đóng)
- Dải trang cuộn ngang được bằng lăn chuột hoặc Shift + lăn chuột; trang đang xem tự cuộn vào tầm nhìn, nên không còn trang bị che khi mở nhiều trang
- Shift + lăn chuột cuộn ngang ở mọi vùng cuộn ngang khác (bảng, trang web) như trình duyệt; Ctrl + lăn chuột vẫn phóng to/thu nhỏ trang web

## Developer

- PageStrip: auxclick (button 1) closes non-home pages, mousedown button 1 prevented (no autoscroll); non-passive wheel listener maps vertical delta to scrollLeft unless Ctrl/Meta; active tab scrollIntoView
