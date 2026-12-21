---
bump: minor
---

## User

- Bấm chuột giữa vào một trang phụ trên dải trang để đóng trang đó (trang chủ không đóng)
- Dải trang cuộn ngang được bằng lăn chuột hoặc Shift + lăn chuột; trang đang xem tự cuộn vào tầm nhìn, nên không còn trang bị che khi mở nhiều trang
- Shift + lăn chuột cuộn ngang ở mọi vùng cuộn ngang khác (bảng, trang web) như trình duyệt
- Phóng to/thu nhỏ trang web như Chrome: Ctrl + lăn chuột, Ctrl + = / Ctrl + −, Ctrl + 0 về 100%. Mức zoom được nhớ theo từng trang web (chung cho mọi tài khoản); khi khác 100%, thanh địa chỉ hiện nút như "110%", bấm để về 100%

## Developer

- PageStrip: auxclick (button 1) closes non-home pages, mousedown button 1 prevented (no autoscroll); non-passive wheel listener maps vertical delta to scrollLeft unless Ctrl/Meta; active tab scrollIntoView
- Zoom: src/main/zoom.ts (Chrome steps, host key, ZoomStore in settings key `pageZoom`); TabManager handles `zoom-changed` (Ctrl+wheel) and applies the stored level on did-navigate and to open pages of the same host; Ctrl+=/−/0 caught in before-input-event of page views and the app window (stops Electron's default menu from zooming the app UI); IPC `tabs:zoom`; TabState.zoom; AddressBar zoom button
