---
bump: minor
---

## User

- Hộp Cookie mới: bấm để chọn một hoặc nhiều dòng, bấm chuột phải để sửa, chép, lưu ra file hoặc xóa
- Chọn và bỏ chọn cookie chỉ bằng bàn phím: phím mũi tên để đi, giữ Ctrl để đi mà không đổi phần đã chọn, phím cách để chọn hoặc bỏ chọn. Cách này dùng được cả ở bảng tài khoản và bảng proxy
- Lọc cookie theo trang đang mở, tên miền và thời hạn
- Xóa nhầm cookie thì bấm "Hoàn tác" ngay dưới bảng
- Khi nhập tài khoản, sửa được cookie của từng dòng trước khi nhập, và thấy rõ cookie nào lỗi, vì sao
- Nút sao chép ở cột Cookie của bảng tài khoản có đủ 5 lựa chọn: chép JSON, cookies.txt, dạng header, lưu file JSON hoặc cookies.txt

## Developer

- Share one `CookieManagerDialog` between account cookies and import rows through the `CookieSource` interface; add `CookieTable`, `CookieToolbar`, `CookieFormDialog`, `CookieImportDialog`
- Replace `cookies:remove` and page/query based export with key based channels: remove many, undo remove, export selected cookies; add `saveAccountCookiesFile`
- Add import session channels to save, remove, undo, import and export the cookies of a row; main checks the row and its duplicates again after each change
- `useRowTable`: Ctrl with a move key moves the current row only; F2 opens the row when no cell is editable
- `MenuEntry` gains `separator` and `shortcut`; `Dialog` gains `onEscape`; `TableStatusBar` gains `hint` and `message`; `UndoBar` gains `hint` and `failedText`
- Add `scripts/e2e/hop-cookie.mjs`, which drives the three cookie dialogs in the real app
