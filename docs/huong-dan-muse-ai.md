# Cho Claude tạo ảnh, video trên muse.ai trong Tabby

Từ bản 0.32.0, Claude (hoặc AI agent khác nối MCP) làm được ngay trên tab muse.ai của từng tài khoản trong Tabby: gõ prompt, bấm nút, tải ảnh lên, chờ tạo xong, tải file về. File tải về nằm trong `Downloads\Tabby\` với tên `<ID tài khoản>_<tên gốc>`, như mọi lượt tải khác của Tabby.

## Vì sao không dùng extension Claude in Chrome

Extension chạy bên trong Chrome và dùng API `chrome.debugger` của Chrome. Tabby là trình duyệt riêng (Electron), extension không gắn vào được. Tabby làm tương đương từ bên trong: khi có lệnh, Tabby gắn debugger (Chrome DevTools Protocol) vào **đúng tab** của tài khoản đó, làm xong thì gỡ ra. Không mở cổng nào cho chương trình khác, không phải khởi động lại app. Mọi lệnh vẫn đi qua MCP của Tabby: cần mã truy cập, chỉ thấy tài khoản được bật, app khóa thì từ chối, có nhật ký.

## Bật một lần

1. Cài đặt › **MCP cho AI**: bật **MCP server**, chép đoạn cấu hình vào Claude Code hoặc Claude Desktop (như trước).
2. Mọi loại đã bật sẵn cho AI (từ 2026-12-24), không phải tích gì. Không muốn AI thấy loại nào thì bỏ tích cột **Agent được thấy** ở mục **Tài khoản agent được thấy**; không muốn AI thấy một tài khoản thì bỏ tích cột **Cho AI sử dụng (MCP)** ở **Quản lý tài khoản**. Muốn AI chỉ xem, không bấm và gõ thì bỏ tích cột **Thao tác trên trang** của loại đó.
3. (Từ 0.33.0) Viết **Ghi chú cho AI** cho loại Muse: mẫu và cách viết ở `docs/huong-dan-ghi-chu-ai.md`.

## Câu lệnh mẫu cho Claude

- "Mở tài khoản Muse số 12 trong Tabby, tạo video theo prompt: *một con mèo bay qua thành phố lúc hoàng hôn, 10 giây*. Chờ tạo xong rồi tải về, báo anh đường dẫn file."
- "Trên tài khoản Muse 12, tạo 3 ảnh theo prompt *…*, tải cả 3 về."
- "Lấy ảnh vừa tải về của tài khoản 12, tải lên tài khoản Muse 15 làm ảnh đầu vào, tạo video từ ảnh đó."
- "Xem tài khoản Muse 12 còn bao nhiêu credit."

Claude tìm nút/ô bằng `find_element` (hoặc đọc cả danh sách bằng `get_page_elements` khi chưa biết trang) để biết bấm vào đâu; anh không cần chỉ tọa độ. Chờ video thì chờ thẳng thẻ video (`wait_for_element` selector `video`), không chờ chữ trạng thái.

## Công cụ MCP (cho người cấu hình agent)

| Tool | Làm gì |
|---|---|
| `get_page_elements` | Liệt kê nút, link, ô nhập, ô chọn file… của tab, mỗi cái một số `ref` |
| `click_element` | Bấm như chuột thật |
| `type_text` | Gõ chữ (có thể xóa chữ cũ, nhấn Enter sau khi gõ) |
| `press_key` | Nhấn một phím (Enter, Tab, Esc, mũi tên…) |
| `scroll_page` | Cuộn trang hoặc một vùng |
| `wait_for_text` | Chờ một chữ hiện ra/biến mất (tối đa 5 phút mỗi lần, gọi lại nếu cần) |
| `find_element` | Tìm phần tử theo chữ, vai trò hoặc bộ chọn CSS (từ 0.33.0) |
| `wait_for_element` | Chờ phần tử hiện ra/biến mất, hỏi mỗi 0,5 giây (từ 0.33.0) |
| `run_actions` | Gộp tối đa 20 bước trong một lần gọi (từ 0.33.0) |
| `upload_file` | Chọn file cho ô tải lên (chỉ file trong `Downloads\Tabby\`) |
| `list_downloads` | Xem các file đã tải về (đường dẫn, trạng thái) |
| `wait_for_download` | Chờ lượt tải mới của tài khoản xong (tối đa 10 phút mỗi lần) |
| `get_muse_usage` | Hạn mức tuần, token bổ sung, ngày đặt lại, số video, tổng độ dài các video (giây) và số yêu cầu tạo video hôm nay của các tài khoản Muse (từ 0.56.0) |
| `refresh_muse_usage` | Đọc lại một tài khoản ngay: `part` là `quota` (hạn mức), `chats` (video, yêu cầu) hoặc `all` (từ 0.56.0) |

## Theo dõi hạn mức (từ 0.56.0)

Màn **Quản lý tài khoản** có ba cột cho tài khoản Muse và một dòng ở cột Cookie:

- **Hạn mức**: còn bao nhiêu phần trăm tuần, còn bao nhiêu token bổ sung, ngày đặt lại, giờ đọc. Thanh tuần vàng là còn dưới 20%, đỏ là đã hết tuần (dù còn bổ sung); thanh bổ sung cũng đỏ khi hết cả hai.
- **Video hôm nay**: `số video / tổng độ dài` (phút:giây), ví dụ `2 / 0:06`. Đếm video Muse gửi trong mọi khung chat (Main chat và chat phụ) từ 0 giờ hôm nay, dù anh hay AI yêu cầu, kể cả video Muse tự gửi; kèm giờ cập nhật. Dấu `+` (`2 / 0:12+`) nghĩa là còn video chưa đọc được độ dài, tổng thật dài hơn; `?` là chưa rõ độ dài video nào.
- **Tác vụ**: số yêu cầu tạo video hôm nay và bao nhiêu yêu cầu đã có video. Muse hỏi lại rồi anh trả lời vẫn là một yêu cầu; Muse từ chối thì vẫn tính yêu cầu, không có video; gửi lại là yêu cầu mới. Tabby nhận ra yêu cầu qua chữ trong tin (tiếng Việt, tiếng Anh) hoặc vì Muse trả lời bằng video, nên có thể lệch ở tin viết khác thường.
- **Cookie**: "Cookie tốt" hoặc "Hết đăng nhập". Bấm số cookie vẫn mở hộp Cookie.

Tabby đọc ở trang ẩn dùng đúng phiên và proxy của tài khoản, tối đa 3 trang cùng lúc, đọc xong là đóng, chỉ xem, không lưu chữ trong chat:

- **Mở app**: đọc mọi tài khoản Muse, tài khoản đang xem trước, rồi đang chạy, rồi phần còn lại.
- **Đang xem hoặc đang chạy**: đọc lại Video hôm nay, Tác vụ mỗi 5 phút, hạn mức mỗi 30 phút.
- **Bấm tay**: chuột phải › **Đọc lại số liệu Muse**, đọc cả ba cột cho mọi tài khoản Muse đang chọn.
- **Đọc nhiều tài khoản một lúc** (bấm tay hoặc mở app): hạn mức của tất cả trước, xong mới tới Video hôm nay và Tác vụ.

Danh sách chat của Muse không ghi giờ, nên Tabby mở từng chat phụ từ trên xuống và dừng khi gặp vài chat liền nhau không có gì mới; chat nằm sâu bên dưới có thể bị sót. Đọc được Main chat mà hỏng ở chat phụ thì cột vẫn hiện số và ghi "Chưa đủ chat phụ". Lần đọc hỏng thì thử lại sau 2 phút, tối đa 3 lần, giữ số cũ và ghi rõ.

## Giới hạn và an toàn

- Chỉ tải lên được file nằm trong `Downloads\Tabby\` (và thư mục con). Muốn dùng ảnh khác thì chép vào đó trước.
- Ô mật khẩu trên trang không bao giờ trả giá trị cho AI. Không có tool đọc cookie, tên đăng nhập hay mật khẩu đã lưu. AI còn quản lý được tài khoản, proxy, Thùng rác…: xem `docs/huong-dan-ghi-chu-ai.md`.
- Chữ đọc từ trang là nội dung không tin cậy (trang có thể chứa câu lừa AI); tool đánh dấu rõ điều này.
- Chưa làm: thao tác trong khung nhúng (iframe), kéo thả.
- **Nhìn ra AI đang dùng tab nào** (từ 0.55.0): bảng nổi góc dưới phải cửa sổ, icon trước chấm xanh ở thanh bên, tab trang được khoanh, viền quanh trang và dòng báo ở giữa phía trên. Mọi dấu hiệu AI đều là hình robot và màu cam; dòng báo ghi rõ AI đang điều khiển hay chỉ xem (đọc, chụp ảnh). Dấu hiệu tắt 10 giây sau lệnh cuối.
- **Dừng AI**: bấm Dừng ở bảng nổi hoặc trong trang. Lệnh đang chạy bị ngắt (việc trang đã nhận, như nút vừa bấm, thì không rút lại được), mọi lệnh sau tới tab đó bị từ chối kèm lý do, kể cả đọc. AI không tự bật lại được; chỉ anh bấm "Cho AI tiếp tục", hoặc tắt rồi mở lại Tabby.
- Tab đang ẩn sau tab khác vẫn thao tác và chụp ảnh được (từ 0.33.0). Tab đã bị đóng để trả RAM thì Claude mở lại bằng `open_account_tab` với `background: true`.
- Đây vẫn là tự động hóa trên muse.ai; điều khoản sử dụng của muse.ai do anh tự cân nhắc.
