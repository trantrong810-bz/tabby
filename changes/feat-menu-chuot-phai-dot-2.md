---
bump: minor
---

## User

- Chuột phải vào trang để tạo mã QR của trang; chép hoặc lưu ảnh mã QR
- Chuột phải vào ảnh, chọn "Tìm ảnh bằng Google Lens" để tìm ảnh giống hoặc nơi có ảnh đó
- Mở bài viết ở chế độ đọc: một cửa sổ riêng chỉ có chữ và ảnh, không menu, không quảng cáo
- Hỏi Gemini về trang hoặc đoạn chữ đang chọn: Tabby chép sẵn và mở Gemini, bạn chỉ cần dán

## Developer

- Add QR code, reading mode, Google Lens and Ask Gemini to the page context menu (page-menu.ts, page-menu-setup.ts, page-reader.ts)
- Run Mozilla Readability in an isolated world and show the article in a script-free window that closes on lock
- Move find in page and the new page tool channels to src/shared/page-tools.ts; add the page:tool event, page:qrCopy and page:qrSave
- Bundle qrcode and @mozilla/readability
