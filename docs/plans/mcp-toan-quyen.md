# MCP toàn quyền: AI làm được mọi việc trong app, trừ đọc cookie, tên đăng nhập, mật khẩu

Chủ dự án chốt 2026-12-24: "Anh muốn AI có full quyền. Chỉ trừ quyền đọc cookie, tên đăng nhập, mật khẩu". Một PR, bản minor. Mở đầu từ đợt rà 28 tool so với 0.51.0.

## Cách hiểu yêu cầu

- **Thấy và thao tác được mọi loại tài khoản**: migration 18 bật "Cho agent thấy" và "Cho AI thao tác trên trang" cho mọi loại đang có; loại mới cũng bật sẵn. Hai công tắc vẫn còn, chủ dự án tắt loại hay tài khoản nào thì AI không thấy; AI không tự bật lại được. Tài khoản đã tắt riêng từ trước giữ tắt.
- **Ghi được, không đọc được**: AI đặt được tên đăng nhập, mật khẩu, khóa 2FA, cookie, nhưng không tool nào trả lại. Mã và khóa 2FA coi như mật khẩu.
- **Tên đăng nhập bị che ở mọi kết quả dạng chữ**, kể cả chữ và tiêu đề trang web (Gmail ghi email trên tiêu đề), ghi chú và lỗi. Tìm tài khoản không so tên đăng nhập, để không dò được. **Ảnh chụp trang không che được**: trang hiện tên đăng nhập thì AI thấy trong ảnh.
- **Chuyển vào Thùng rác không hỏi** (khôi phục được). **Việc không hoàn tác được vẫn hỏi trên app**: xóa vĩnh viễn, xóa proxy, xóa cookie, mở file chạy được, xóa loại có tài khoản AI không thấy.
- Không đưa vào MCP: xuất/nhập CSV và file proxy (chứa mật khẩu), mã PIN và khóa app, cài đặt của chính MCP (cổng, mã truy cập, công tắc).

## Ảnh hưởng MCP

Sửa: `list_accounts`, `search_accounts` (không trả tên đăng nhập, thêm ghi chú, nhãn, proxy, luôn chạy), `create_account`, `update_account`, `delete_account`, `delete_account_type`, `list_tabs` (trạng thái, các trang, lỗi tải, trình duyệt "Trống"), `open_account_tab`, `navigate_tab`, `get_tab_text` (báo trang lỗi). Mọi tool nhận `account_id` về tab nhận cả id âm của trình duyệt "Trống".

Thêm:

| Nhóm | Tool |
|---|---|
| Trang trong tab | `open_page`, `switch_page`, `close_page`, `go_back`, `go_forward`, `reload_tab`, `zoom_tab` |
| Trình duyệt riêng | `open_blank_browser`, `save_browser_account`, `switch_browser_account` |
| Loại tài khoản | `update_account_type`, `reorder_account_types` |
| Tài khoản | `update_accounts`, `delete_accounts`, `set_account_secrets`, `import_cookies`, `clear_cookies` |
| Thùng rác | `list_trash`, `restore_from_trash`, `delete_forever` |
| Proxy | `list_proxies`, `create_proxy`, `update_proxy`, `delete_proxies`, `check_proxies`, `set_proxy` |
| App | `control_download`, `get_tab_settings`, `update_tab_settings`, `get_app_info` |

## Thiết kế

- `src/main/mcp/scope.ts`: phần dùng chung (phạm vi thấy được, lỗi, kiểu `ToolDeps`). `src/main/mcp/manage-tools.ts`: tool quản lý mới. `tools.ts` giữ tool cũ và ghép danh sách.
- `callTool` cho mọi kết quả và lỗi đi qua `usernameHider` (`src/main/hide-usernames.ts`) với tên đăng nhập của mọi tài khoản (kể cả Thùng rác) và mọi proxy.
- Tool gọi đúng các đối tượng mà IPC của giao diện đang gọi, nên áp proxy, mở tab ghim, tải lại danh sách chạy như người dùng bấm.
- `TabManager.loadError(id)`: lỗi tải của trang đang xem, để không báo "đã tải xong" khi đang hiện trang lỗi.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, file chỉ Claude được sửa (`src/main/mcp/*`, `src/shared/*`), file lớn (`tabs.ts`, `index.ts`, i18n), migration, e2e, tài liệu |
| DeepSeek | Task 1: che tên đăng nhập. Task 2: dữ liệu trả cho AI |

Chú thích tiếng Việt, ngắn. Không thêm thư viện, không dùng `any`, không tắt eslint.

## Task 1: Che tên đăng nhập

Sửa `src/main/hide-usernames.ts`. Test: `src/main/hide-usernames.test.ts`.

- `usernameHider(usernames)` trả hàm nhận một giá trị bất kỳ (chuỗi, mảng, object lồng nhau) và trả bản sao đã thay mọi tên đăng nhập trong **giá trị chuỗi** bằng `HIDDEN_USERNAME`. Không đổi tên khóa của object, không đổi số, boolean, null, undefined; không sửa giá trị gốc.
- Bỏ khoảng trắng hai đầu tên; bỏ tên rỗng hoặc ngắn hơn `MIN_LENGTH` ký tự. Không còn tên nào thì trả nguyên giá trị.
- So không phân biệt hoa thường. Tìm cả dạng `encodeURIComponent` của tên (link chứa `an%40x.vn`).
- Chỉ thay khi không dính chữ hoặc số ở hai bên: ngay trước và ngay sau không phải `\p{L}` hay `\p{N}` (dùng lookbehind/lookahead, cờ `giu`). Dạng đã mã hóa có thể đứng ngay sau `%XX` (vd `%20an%40x.vn`), khi đó vẫn phải thay.
- Tên dài so trước tên ngắn, để `an@x.vn.com` không bị thay nửa chừng bằng `an@x.vn`.
- Escape ký tự đặc biệt của regex trong tên, sao cho hợp lệ với cờ `u` (không escape ký tự `-` hay `@`).
- Regex chỉ tạo một lần cho mỗi lần gọi `usernameHider`.

## Task 2: Dữ liệu trả cho AI

Sửa `src/main/agent-views.ts`. Đọc: `src/shared/types.ts`. Test: `src/main/agent-views.test.ts`.

Viết thân các hàm theo kiểu trả về đã khai báo trong file; tên khóa kiểu snake_case đúng như kiểu. Không đưa thêm trường nào khác (nhất là `uid`, `username`, cờ `mcp*`).

- `agentAccount`: `name` là `#ID (tên gợi nhớ)`, không có tên gợi nhớ thì `#ID`; `has_username` là tên đăng nhập khác null và khác chuỗi rỗng.
- `agentTab(tab, loadError)`: `browser` là `'blank'` khi `tab.blank` khác null, ngược lại `'account'`. `type_id`, `proxy_id`, `saved_accounts` chỉ có khi là `'blank'`; `saved_accounts` là danh sách `{ page_id, account_id }` của các trang đã lưu (bỏ trang có giá trị null). `load_error` chỉ có khi `loadError` khác null. `pages` theo thứ tự nhận được, `active` khi trang là `activePageId`.
- `agentProxy`: `has_login` là `username` khác rỗng.
- `agentTrash(trash, visibleTypeIds)`: chỉ giữ loại có id trong `visibleTypeIds`, và tài khoản có `mcpEnabled` thuộc loại đó.
