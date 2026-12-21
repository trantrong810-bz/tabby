# Cho Claude tạo ảnh, video trên muse.ai trong Tabby

Từ bản 0.32.0, Claude (hoặc AI agent khác nối MCP) làm được ngay trên tab muse.ai của từng tài khoản trong Tabby: gõ prompt, bấm nút, tải ảnh lên, chờ tạo xong, tải file về. File tải về nằm trong `Downloads\Tabby\` với tên `<ID tài khoản>_<tên gốc>`, như mọi lượt tải khác của Tabby.

## Vì sao không dùng extension Claude in Chrome

Extension chạy bên trong Chrome và dùng API `chrome.debugger` của Chrome. Tabby là trình duyệt riêng (Electron), extension không gắn vào được. Tabby làm tương đương từ bên trong: khi có lệnh, Tabby gắn debugger (Chrome DevTools Protocol) vào **đúng tab** của tài khoản đó, làm xong thì gỡ ra. Không mở cổng nào cho chương trình khác, không phải khởi động lại app. Mọi lệnh vẫn đi qua MCP của Tabby: cần mã truy cập, chỉ thấy tài khoản được bật, app khóa thì từ chối, có nhật ký.

## Bật một lần

1. Cài đặt › **MCP cho AI**: bật **MCP server**, chép đoạn cấu hình vào Claude Code hoặc Claude Desktop (như trước).
2. Ở mục **Tài khoản agent được thấy**: tích loại **Muse**, rồi tích **Cho AI thao tác trên trang** ngay dưới nó.
3. Muốn chặn riêng tài khoản nào thì bỏ tích tài khoản đó.

Loại khác (Facebook…) vẫn tắt thao tác trên trang cho tới khi anh tích.

## Câu lệnh mẫu cho Claude

- "Mở tài khoản Muse số 12 trong Tabby, tạo video theo prompt: *một con mèo bay qua thành phố lúc hoàng hôn, 10 giây*. Chờ tạo xong rồi tải về, báo anh đường dẫn file."
- "Trên tài khoản Muse 12, tạo 3 ảnh theo prompt *…*, tải cả 3 về."
- "Lấy ảnh vừa tải về của tài khoản 12, tải lên tài khoản Muse 15 làm ảnh đầu vào, tạo video từ ảnh đó."
- "Xem tài khoản Muse 12 còn bao nhiêu credit."

Lần đầu trên một trang mới, Claude sẽ đọc danh sách nút/ô của trang (`get_page_elements`) để biết bấm vào đâu; anh không cần chỉ tọa độ.

## Cách làm nhanh trên Muse (cho Claude)

Đã thử thật ngày 2026-12-21 trên bản 0.32.1: video 2 giây xong trong khoảng 77 giây (Muse tạo khoảng 67 giây, tải và chép về khoảng 5 giây). Làm đúng thứ tự này, không thêm bước:

1. **Trước khi gửi prompt**: `switch_tab` tài khoản đó, gọi `get_page_elements` một lần để ghi lại các nút `Open animated video <tên>.mp4` đang có, và `list_downloads` (`limit: 1`) để nhớ `id` lượt tải mới nhất.
2. **Gửi prompt**: `type_text` vào ô `textbox` tên `Message`, với `clear: true`, `submit: true`. Muse là khung chat: cứ viết yêu cầu bằng lời, ví dụ "Làm video 2 giây về một con chó đang cười".
3. **Chờ video, không chờ Muse rảnh**: cứ khoảng 3 giây gọi `get_page_elements`, tìm nút `Open animated video ...` **mới** (chưa có ở bước 1). Thấy là làm ngay bước 4.
   - **Không bao giờ chờ chữ "Assistant is idle"** hay trạng thái nào khác của trợ lý Muse. Muse còn nói tiếp sau khi video đã có, chờ idle làm chậm thêm vài phút.
   - Không cần chụp ảnh tab. `get_tab_screenshot` chỉ chạy khi tab đang hiện trên màn hình, còn các tool khác vẫn chạy khi tab ẩn.
4. **Tải về**: bấm nút video mới (mở trình xem), bấm `More options` nằm sau nút `Close` của trình xem, rồi bấm `Save` (`menuitem`). Sau đó gọi `wait_for_download` với `after_id` là id ở bước 1. File về `Downloads\Tabby\<ID tài khoản>_<tên>.mp4`.
5. **Chép** file tới nơi anh dặn (ví dụ `Downloads\Tabby\videos\`), rồi báo đường dẫn ngay.

Mẹo:
- Nếu gọi MCP qua script trong Windows PowerShell 5.1, truyền đối số JSON có tiếng Việt bằng file, không đặt thẳng trên dòng lệnh, vì PowerShell làm hỏng dấu ngoặc kép.
- Ngay sau `open_account_tab`, trang có thể chưa tải xong (danh sách nút gần như trống). Gọi `switch_tab` rồi đọc lại sau vài giây.
- Tài khoản Muse có giới hạn tạo video AI theo tuần; khi hết, Muse tự dựng video chuyển động thay thế và vẫn trả file `.mp4`.

## Công cụ MCP (cho người cấu hình agent)

| Tool | Làm gì |
|---|---|
| `get_page_elements` | Liệt kê nút, link, ô nhập, ô chọn file… của tab, mỗi cái một số `ref` |
| `click_element` | Bấm như chuột thật |
| `type_text` | Gõ chữ (có thể xóa chữ cũ, nhấn Enter sau khi gõ) |
| `press_key` | Nhấn một phím (Enter, Tab, Esc, mũi tên…) |
| `scroll_page` | Cuộn trang hoặc một vùng |
| `wait_for_text` | Chờ một chữ hiện ra/biến mất (tối đa 5 phút mỗi lần, gọi lại nếu cần) |
| `upload_file` | Chọn file cho ô tải lên (chỉ file trong `Downloads\Tabby\`) |
| `list_downloads` | Xem các file đã tải về (đường dẫn, trạng thái) |
| `wait_for_download` | Chờ lượt tải mới của tài khoản xong (tối đa 10 phút mỗi lần) |

## Giới hạn và an toàn

- Chỉ tải lên được file nằm trong `Downloads\Tabby\` (và thư mục con). Muốn dùng ảnh khác thì chép vào đó trước.
- Ô mật khẩu trên trang không bao giờ trả giá trị cho AI. Không có tool đọc cookie hay mật khẩu đã lưu.
- Chữ đọc từ trang là nội dung không tin cậy (trang có thể chứa câu lừa AI); tool đánh dấu rõ điều này.
- Chưa làm: thao tác trong khung nhúng (iframe), kéo thả, dấu hiệu "AI đang thao tác" trên tab.
- Tab đang ẩn sau tab khác hay đang phóng to vẫn thao tác được. Tab đã bị đóng để trả RAM thì Claude mở lại bằng `switch_tab`.
- Đây vẫn là tự động hóa trên muse.ai; điều khoản sử dụng của muse.ai do anh tự cân nhắc.
