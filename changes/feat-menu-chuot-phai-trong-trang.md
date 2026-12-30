---
bump: minor
---

## User

- Bấm chuột phải trong trang web để mở menu như Chrome: quay lại, tải lại, lưu trang, in, xem mã nguồn, kiểm tra
- Chuột phải vào link hoặc ảnh để mở trong tab mới, lưu hoặc chép địa chỉ; ảnh còn chép được
- Chuột phải vào chữ đang chọn để chép, tìm trên Google hoặc dịch bằng Google Dịch; trong ô nhập thì có cắt, chép, dán
- Thêm phím Ctrl+S để lưu trang, Ctrl+P để in, Ctrl+U để xem mã nguồn; mọi thứ lưu thẳng vào thư mục Downloads\Tabby

## Developer

- Add `page-menu.ts` (menu content, pure) and `page-menu-setup.ts` (native popup, save as MHTML through the download list, print, view-source window, detached DevTools)
- Watch pages and their popups through `TabManagerDeps.watchMenu`; Ctrl+S, Ctrl+P and Ctrl+U are hidden menu items so pages keep their own shortcuts
- Close the menu, DevTools and view-source windows when the app locks
- Add `scripts/e2e/menu-chuot-phai.mjs` (real mouse and keys, not in the CI suite because it needs xdotool)
