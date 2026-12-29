---
bump: minor
---

## User

- Lưu được tài khoản từ bất cứ tab nào của bất cứ trình duyệt nào. Đang xem Facebook trong trình duyệt của Muse, chỉ cần bấm "Lưu tài khoản Facebook"; lưu xong bạn vẫn ở đúng trang đang xem
- Tabby tự nhận ra trang thuộc loại tài khoản nào; nhiều loại dùng chung một trang thì hỏi bạn chọn
- Chưa đăng nhập thì Tabby báo và không lưu. Tài khoản Facebook đã có trong Tabby thì hỏi cập nhật tài khoản cũ hay lưu thành mới
- Khi trùng loại với tài khoản hoặc tab khác của trình duyệt, trang vừa lưu mở lại ở một trình duyệt riêng mới; Tabby báo trước vì có trang sẽ bắt đăng nhập lại
- Ô tài khoản cạnh thanh địa chỉ đổi theo tab đang xem, nên luôn biết tab đó là tài khoản nào
- Tên loại tài khoản ở thông báo, Thùng rác, Tìm nhanh và các hộp hỏi đều có icon đứng trước

## Developer

- Add `TabState.pageSaves` (`PageSave`) and drop `BlankBrowser.saved`; `BlankBrowsers` now also tracks saved pages and a changed login in browsers of accounts
- Add `SaveAccount` (`check`, `save`), `save-sign-in.ts` and the pure `nextSaveStep`; IPC `checkSaveAccount` and `saveAccountFromPage(browserId, pageId, target, answers)`
- Add `TabManager.moveToAccount`, which reopens a page at the same address in the browser of its new account
- MCP `save_browser_account` works on any page; new inputs `even_if_signed_out`, `update_account_id`, `as_new`, `move`; `list_tabs` reports `saved_accounts` for every browser
- Add `TypeText`, `TypeName`, `Sentence` so a type name always has its icon
- `COOKIE_ONLY_SITES` is empty until sites are tested for real, so every move warns first
