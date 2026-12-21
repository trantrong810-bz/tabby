# Ghi chú cho AI: dùng Tabby với mọi trang

Từ 0.33.0, mỗi loại tài khoản có ô **Ghi chú cho AI** (Cài đặt › MCP cho AI, dưới tên loại đã bật). AI đọc ghi chú này mỗi khi mở tab của loại đó (`open_account_tab` trả về `ai_notes`). Phần riêng của từng trang (bấm vào đâu, dấu hiệu "xong" là gì) nằm ở đây, **không nằm trong code**: thêm trang mới chỉ cần bật loại, tích "Cho AI thao tác trên trang" và viết vài dòng.

## Viết ghi chú thế nào

- Viết ngắn, mỗi dòng một ý, bằng tiếng Việt hoặc tiếng Anh.
- Nói **dấu hiệu xong là phần tử kết quả**, không phải chữ trạng thái. Ví dụ "xong khi có thẻ video", không phải "chờ chữ idle".
- Nếu biết bộ chọn CSS ổn định (xem bằng chuột phải › Kiểm tra trong Chrome) thì ghi vào; AI dùng nó với `find_element` / `wait_for_element`.
- Ghi điều AI không được làm (vd "không bấm Đăng nếu anh chưa duyệt nội dung").
- Ghi chú chỉ anh sửa được trong app; AI không tự sửa ghi chú.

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

## Nối AI agent vào Tabby

Cài đặt › MCP cho AI › tab **Cài đặt MCP cho Claude và AI agent** › **Kết nối từ AI agent**: chọn agent rồi bấm nút chép trong khối lệnh.

| Agent | Cách nối |
|---|---|
| Claude Code | `claude mcp add --scope user tabby -- "<Tabby.exe>" --mcp-stdio`, chạy một lần trong PowerShell. `--scope user`: mọi thư mục, kể cả phiên Remote Control trong `D:\dev\tabby`, đều có Tabby. |
| Claude Desktop | Thêm đoạn JSON vào `claude_desktop_config.json` rồi mở lại Claude Desktop. |
| GPT (Codex) | `codex mcp add tabby -- "<Tabby.exe>" --mcp-stdio`. Codex CLI, app desktop và tiện ích IDE của OpenAI dùng chung cấu hình. |
| Grok (Grok Build) | `grok mcp add tabby -- "<Tabby.exe>" --mcp-stdio`. |

Mọi lệnh đi qua cầu nối `--mcp-stdio` có sẵn trong Tabby, cầu nối tự đọc mã truy cập trên máy: lệnh **không chứa mã**, đổi mã không phải chạy lại. Đã chạy lệnh Claude Code cũ (HTTP kèm mã) thì chạy `claude mcp remove tabby` rồi chạy lệnh mới. Chỉ liệt kê agent có hỗ trợ MCP trên máy; ChatGPT và Grok bản web không nối được vì chỉ nhận MCP có địa chỉ công khai.
