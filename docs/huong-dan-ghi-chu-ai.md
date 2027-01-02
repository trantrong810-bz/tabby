# Ghi chú cho AI: dùng Tabby với mọi trang

Từ 0.33.0, mỗi loại tài khoản có ô **Ghi chú cho AI** (Cài đặt › MCP cho AI, dưới tên loại). AI đọc ghi chú này mỗi khi mở tab của loại đó (`open_account_tab` trả về `ai_notes`). Phần riêng của từng trang (bấm vào đâu, dấu hiệu "xong" là gì) nằm ở đây, **không nằm trong code**: thêm trang mới chỉ cần thêm loại (đã bật sẵn cho AI) và viết vài dòng.

## Viết ghi chú thế nào

- Viết ngắn, mỗi dòng một ý, bằng tiếng Việt hoặc tiếng Anh.
- Nói **dấu hiệu xong là phần tử kết quả**, không phải chữ trạng thái. Ví dụ "xong khi có thẻ video", không phải "chờ chữ idle".
- Nếu biết bộ chọn CSS ổn định (xem bằng chuột phải › Kiểm tra trong Chrome) thì ghi vào; AI dùng nó với `find_element` / `wait_for_element`.
- Ghi điều AI không được làm (vd "không bấm Đăng nếu anh chưa duyệt nội dung").
- Từ 2026-12-24 AI cũng sửa được ghi chú này (`update_account_type`), nên có thể nhờ AI viết giúp sau khi nó làm thử trên trang.

## Ghi chú mẫu

Các mẫu dưới đây **chưa thử trên trang thật**; anh dán vào rồi sửa theo trang anh thấy.

Từ 0.36.0, các loại có sẵn Gmail, ChatGPT, Claude, Gemini, YouTube đã điền sẵn ghi chú mẫu (nội dung ở migration 13 trong `src/main/db.ts`); ChatGPT, Claude, Gemini dùng cùng mẫu ChatGPT dưới đây.

### Muse (muse.ai)

```
- Tạo video: gõ prompt vào ô mô tả, bấm nút tạo.
- Xong khi trên trang có thẻ video mới: wait_for_element selector "video" (src của video là link file). Không chờ chữ "Assistant is idle".
- Tải về: bấm nút tải của video đó rồi wait_for_download; báo đường dẫn file.
- Ảnh đầu vào chỉ lấy từ Downloads\Tabby.
```

### ChatGPT (chatgpt.com)

```
- Gõ câu hỏi vào ô soạn tin (role textbox) rồi Enter (type_text submit: true).
- Đang trả lời thì có nút "Stop"; trả lời xong khi nút đó hết: wait_for_element text "Stop" role button gone: true.
- Đọc câu trả lời mới nhất bằng get_tab_text (chỉ lấy đoạn cuối).
- Không mở cài đặt tài khoản, không xóa đoạn chat.
```

### Facebook (facebook.com)

```
- Tin nhắn: mở https://www.facebook.com/messages/ bằng navigate_tab.
- Tìm cuộc trò chuyện bằng find_element theo tên người.
- Chỉ đọc và tóm tắt tin; chỉ gửi trả lời khi anh đã duyệt câu trả lời.
- Không đăng bài, không kết bạn, không bấm quảng cáo.
```

## AI làm nhanh thế nào (0.33.0)

Học theo cách extension Claude in Chrome làm:

| Cách | Tool |
|---|---|
| Tìm đúng phần tử thay vì đọc cả trang | `find_element` (chữ, vai trò, bộ chọn CSS; trả cả `src` của video/ảnh và `href` của link) |
| Thấy kết quả ngay sau mỗi bước | `click_element`, `type_text`, `press_key`, `scroll_page`, `run_actions` trả kèm ảnh nhỏ |
| Chờ đúng kết quả, hỏi mỗi 0,5 giây | `wait_for_element` (hoặc chờ phần tử biến mất với `gone: true`) |
| Gộp nhiều bước trong một lần gọi | `run_actions` (tối đa 20 bước, dừng ở bước lỗi đầu tiên) |
| Làm ở nền, không đổi màn hình anh đang xem | `open_account_tab` với `background: true`; mọi tool chạy được trên tab ẩn, kể cả chụp ảnh |
| Mở và chuyển trang chờ tải xong | `open_account_tab`, `navigate_tab` |
| Tab AI đang dùng không bị ngủ hay đóng | tự động |

Hướng dẫn chung cho AI được gửi lúc kết nối (phần `instructions` của MCP server), nên mọi agent nối vào Tabby đều biết các cách trên.

## AI quản lý app được những gì

Từ 2026-12-24 AI làm được gần như mọi việc trong app (chủ dự án: "Anh muốn AI có full quyền. Chỉ trừ quyền đọc cookie, tên đăng nhập, mật khẩu").

| Nhóm | Tool |
|---|---|
| Tab và trang | `open_page`, `switch_page`, `close_page`, `reopen_closed_page` (mở lại tab vừa đóng), `go_back`, `go_forward`, `reload_tab`, `zoom_tab` |
| Trình duyệt "Trống" | `open_blank_browser`: theo loại (`type_id`), hoặc thêm tab "Trống" ở Google vào một trình duyệt đang mở như nút + (`in_browser_of`) |
| Nhiều tài khoản chung một trình duyệt | `list_tabs` có `browser_number`: tài khoản cùng số thì nằm cạnh nhau. `open_account_tab` với `in_browser_of` mở tài khoản cạnh một tài khoản đang mở; `switch_browser_account` chỉ đổi tài khoản của tab đang xem; `close_tab` chỉ đóng các tab của đúng tài khoản đó |
| Tên trình duyệt | `rename_browser` đặt tên, để trống là về tên mặc định; `list_tabs` có `browser_name` |
| Lưu tài khoản từ trang đang mở | `save_browser_account`: trang của bất cứ trình duyệt nào. Tool dừng và nói lý do khi trang chưa đăng nhập, tài khoản đã có trong Tabby (`update_account_id`, đang mở thì các tab của nó tải lại; hoặc `as_new`), hoặc trang phải mở lại thành tab của tài khoản đó, vẫn ở trình duyệt đang xem (`move`); trang lạ có vẻ chưa đăng nhập thì cần `even_if_signed_out`. `list_tabs` có `saved_accounts`: trang nào đã lưu thành tài khoản nào |
| Loại, tài khoản | `update_account_type`, `reorder_account_types`, `update_accounts`, `delete_accounts` |
| Chỉ ghi, không đọc lại được | `set_account_secrets` (mật khẩu, 2FA), `import_cookies` |
| Thùng rác | `list_trash`, `restore_from_trash`, `delete_forever` |
| Proxy | `list_proxies`, `create_proxy`, `update_proxy`, `delete_proxies`, `check_proxies`, `set_proxy` |
| Lịch sử thay đổi | `list_activity`: ai (anh hay AI) đã thêm, sửa, xóa tài khoản, proxy, cookie nào, video nào tải xong hay lỗi, trong 90 ngày; chỉ có tên trường và số lượng |
| Cảnh báo cần xử lý | `list_alerts`: proxy lỗi, proxy hết hạn hoặc sắp hết hạn, tài khoản bị đăng xuất; chỉ xem. Đặt ngày hết hạn proxy bằng `expires_on` ở `create_proxy`, `update_proxy` |
| Tải video từ link | `get_video_info`, `download_video` (mặc định MP4 480p), `wait_for_video`, `list_videos`, `control_video`, `install_video_tools`, `list_video_sites` (trang nào hỗ trợ). Lần đầu AI hỏi anh trước khi tải bộ công cụ (khoảng 163 MB); link playlist thì AI thấy danh sách video và tải được đúng những video anh muốn; cả playlist thì AI nói số video và hỏi anh trước. Không cần mở tài khoản nào. Trang hay đòi xác minh robot (YouTube khoảng một nửa số lần thử): AI thử lại một lần sau vài phút. Video cần đăng nhập thì anh lưu cookie ở Tiện ích › Tải video, không gửi cookie vào chat; AI dùng bằng `use_cookies`, Tabby hỏi anh lần đầu cho mỗi trang. Trang có thể khóa tài khoản của cookie, nên dùng tài khoản phụ. Video có khóa bản quyền thì không tải được |
| App | `control_download`, `get_tab_settings`, `update_tab_settings`, `get_app_theme`, `set_app_theme`, `get_app_info` (phiên bản và hướng dẫn hiện tại cho AI; AI gọi trước mỗi việc mới), `update_app_settings` (thu xuống khay, tự chạy cùng Windows, mở gì khi khởi động) |

- **Hỏi anh trên app trước** (hết 60 giây thì từ chối): xóa vĩnh viễn, xóa proxy, xóa cookie, mở file chạy được, xóa loại có tài khoản đang ẩn với AI. Chuyển vào Thùng rác thì không hỏi.
- **Mọi thay đổi AI làm hiện ở chuông thông báo** (số đỏ ở cột trái). AI không đánh dấu đã đọc và không gỡ được thông báo hay cảnh báo.
- **Tên đăng nhập bị che** thành `[hidden username]` trong mọi kết quả dạng chữ. Ảnh chụp trang thì không che được: trang hiện tên đăng nhập thì AI thấy trong ảnh.
- **AI đọc được ghi chú và nhãn của tài khoản**: đừng ghi mật khẩu vào ghi chú.
- **Không có trong MCP**: xuất/nhập CSV và file proxy, mã PIN và khóa app, cài đặt của chính MCP.

## Nối AI agent vào Tabby

Cài đặt › MCP cho AI › tab **Cài đặt MCP cho Claude và AI agent** › **Kết nối từ AI agent**: chọn agent rồi bấm nút chép trong khối lệnh.

| Agent | Cách nối |
|---|---|
| Claude Code | `claude mcp add --scope user tabby -- "<tabby-mcp.exe>"`, chạy một lần trong PowerShell. `--scope user`: mọi thư mục, kể cả phiên Remote Control trong `D:\dev\tabby`, đều có Tabby. |
| Claude Desktop | Thêm đoạn JSON vào `claude_desktop_config.json` rồi mở lại Claude Desktop. |
| GPT (Codex) | `codex mcp add tabby -- "<tabby-mcp.exe>"`. Codex CLI, app desktop và tiện ích IDE của OpenAI dùng chung cấu hình. |
| Grok (Grok Build) | `grok mcp add tabby -- "<tabby-mcp.exe>"`. |

Mọi lệnh chạy cầu nối `%APPDATA%\Tabby\mcp\tabby-mcp.exe` do Tabby tự đặt vào (màn hình trên ghi sẵn đường dẫn đầy đủ), cầu nối tự đọc mã truy cập trên máy: lệnh **không chứa mã**, đổi mã không phải chạy lại. Đã chạy lệnh Claude Code cũ (HTTP kèm mã) thì chạy `claude mcp remove tabby` rồi chạy lệnh mới. Chỉ liệt kê agent có hỗ trợ MCP trên máy; ChatGPT và Grok bản web không nối được vì chỉ nhận MCP có địa chỉ công khai.

**Đang dùng lệnh cũ có `--mcp-stdio`** (trước 0.74.0): vẫn chạy, nhưng mỗi lần Tabby cập nhật thì mất kết nối tới khi mở lại Claude Desktop, vì bộ cài đóng mọi tiến trình trong thư mục cài. Đổi một lần sang lệnh mới:

- Claude Desktop: thay mục `"tabby"` trong `claude_desktop_config.json` bằng đoạn mới, thoát hẳn rồi mở lại.
- Claude Code: `claude mcp remove --scope user tabby`, rồi chạy lệnh mới.

Với cầu nối mới, mở Claude trước hay mở Tabby trước đều được. Tabby đang cập nhật thì lệnh đang chờ được gửi lại khi Tabby mở lên (tối đa 45 giây).
