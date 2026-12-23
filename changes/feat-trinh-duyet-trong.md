---
bump: minor
---

## User

- Nút + cạnh loại tài khoản giờ mở một trình duyệt mới chưa thuộc tài khoản nào, ghi là "Trống", để đăng nhập trước rồi lưu sau
- Mỗi tab trong trình duyệt "Trống" có nút "Lưu tài khoản": bấm là có tài khoản mới kèm đăng nhập, app tự nhận loại theo trang web
- Tài khoản vừa lưu được cập nhật đăng nhập liên tục cho tới khi đóng trình duyệt đó
- App hỏi trước khi đóng hoặc đổi tài khoản nếu còn tab chưa lưu; tắt app thì lần sau mở lại vẫn còn
- Thêm tài khoản bằng tay giờ nằm ở Quản lý tài khoản
- Bấm Esc trong hộp Thêm tài khoản không còn đóng luôn màn Quản lý tài khoản

## Developer

- `BlankBrowsers` (`src/main/blank-browsers.ts`): browsers with negative ids and their own `acc-<uid>` partition, persisted in the `blankBrowsers` setting
- `TabState.blank`, IPC `tabs:openBlank` and `tabs:saveAccount`; tab IPC takes negative browser ids through `validateBrowserId`
- `TabManager.show`, `restore`, `onOpened`, `onClosed`: a saved account goes to the tab it came from until it gets its own browser
- `cookieEditor.mirror` copies one site's cookies between partitions; only a SHA-256 of the identity cookie is stored
- `typeForUrl` in `src/shared/type-match.ts`; new `SaveAccount`, `SaveTypeDialog`, `UnsavedTabsDialog`
- `AccountsScreen` ignores Escape while any dialog is open
- e2e `scripts/e2e/trinh-duyet-trong.mjs`; older batch-specific e2e scripts that add accounts from the sidebar are not updated
