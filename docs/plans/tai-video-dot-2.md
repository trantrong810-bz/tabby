# Tải video, đợt 2: cookie, danh sách trang hỗ trợ, dặn AI về xác minh robot

**Trạng thái: đã chọn phương án, chờ duyệt ảnh mẫu (2027-01-02), chưa viết code.** Nối tiếp `tien-ich-tai-video.md`.

Chủ dự án, 2027-01-02:

- "Dặn AI rằng các trang sẽ có lúc đòi xác minh robot hoặc tương tự. Lúc thử, khoảng một nửa số lần bị"
- "Phải có nơi liệt kê danh sách website mà tool đang hỗ trợ"
- "Video mà cần cookie để tải thì cần input cookie"

## Chủ dự án đã chọn (2027-01-02): 1A 2A 3B

"1a 2a 3b. Cần có cảnh báo tài khoản có thể bị khóa, gợi ý dùng tài khoản phụ trước khi tải".

1. Cookie lấy từ tài khoản đang có trong Tabby, hoặc dán, hoặc mở file.
2. Nhớ theo từng trang, mã hóa trên máy, xóa được bất cứ lúc nào.
3. AI được dùng sau khi chủ dự án **cho phép một lần cho mỗi trang**. Lần đầu Tabby hỏi trên app, hộp hỏi có cảnh báo; bật, tắt lại bằng ô "Cho AI dùng cookie này mà không hỏi lại". Xóa hoặc đổi cookie thì phải cho phép lại.
4. **Mỗi lần tải bằng cookie** đều hiện cảnh báo ngay trên nút Tải: trang có thể khóa tài khoản, nên dùng tài khoản phụ. AI cũng phải nói câu này với người dùng trước khi tải.

## Phần 1: dặn AI về xác minh robot

- Câu dặn trong `MCP_INSTRUCTIONS`, mô tả `get_video_info`, `download_video` và lý do lỗi `bot`, `login`: trang nào cũng có lúc đòi xác minh robot hoặc đăng nhập; **YouTube khoảng một nửa số lần khi thử** (số này chỉ đo ở YouTube). Link không hỏng: Tabby đã tự thử lại một lần, AI chờ vài phút rồi thử lại tối đa một lần, sau đó báo người dùng và gợi ý dùng cookie. Không mở trình duyệt để lách, không thử dồn dập.
- Màn Tải video hiện cùng lời giải thích khi gặp lỗi này, kèm nút "Dùng cookie".

## Phần 2: danh sách trang hỗ trợ

- Nút **"Trang hỗ trợ"** ở màn Tải video, mở danh sách có ô tìm:
  - Trên cùng là trang **Tabby đã tải thử thật**: YouTube, Facebook, TikTok.
  - Dưới là mọi trang yt-dlp khai báo (hơn 1.700 mục, gom các mục con của cùng một trang), trang nào yt-dlp ghi đang hỏng thì có nhãn "Đang hỏng".
- Lấy từ chính bản yt-dlp trên máy (`--list-extractors`), đọc lại sau mỗi lần yt-dlp cập nhật, nên không cũ đi như danh sách viết tay.
- Ghi rõ: có tên không bảo đảm tải được, không có tên vẫn có thể tải được; cách chắc nhất là dán link thử (yt-dlp cũng nói vậy).

## Phần 3: cookie

**Giao diện.** Khi lỗi `login` hoặc `bot`, dưới ô link hiện "Trang này cần đăng nhập" và nút **Dùng cookie**; nút cũng có sẵn khi chưa lỗi. Hộp thoại: dán, mở file (JSON, Netscape `cookies.txt`, dòng `Cookie:`, bộ đọc đã có ở `src/shared/cookies.ts`), hoặc chọn tài khoản cùng trang (1A). Sau khi lưu chỉ hiện tên trang, số cookie, ngày lưu và nút Xóa, không hiện lại giá trị.

**Cảnh báo ngay trong hộp thoại.** Trang có thể khóa tạm hoặc vĩnh viễn tài khoản dùng để tải ([yt-dlp cảnh báo với YouTube](https://github.com/yt-dlp/yt-dlp/wiki/Extractors#exporting-youtube-cookies)), nên dùng tài khoản phụ. YouTube đổi cookie liên tục ở tab đang mở, nên cookie có thể hết hạn sớm: khi đó báo "Cookie đã hết hạn, dán lại".

**An toàn**

- Chỉ giữ cookie thuộc đúng trang của link (`belongsToSite`); cookie của trang khác bị bỏ trước khi lưu.
- Lưu mã hóa bằng khóa dữ liệu của app (`seal`/`open` ở `vault.ts`), bảng `video_cookies`, migration 26. App khóa hẳn thì không dùng được.
- yt-dlp chỉ nhận cookie qua file (`--cookies FILE`) và ghi đè lại file đó. File nằm trong thư mục tạm riêng của lần chạy, xóa ngay khi xong, hủy hoặc lỗi; mở app thì dọn phần còn sót (app bị tắt ngang). Không đưa giá trị vào tham số dòng lệnh.
- **Không tự dùng cookie.** Mặc định tải không cookie; người dùng chọn thì mới dùng, và chỉ cho lần tải đó.
- Không ghi cookie vào nhật ký, thông báo, lỗi. Lỗi của yt-dlp được lọc trước khi hiện.
- Không dùng `--cookies-from-browser`: nó đọc toàn bộ cookie của Chrome, Edge trên máy.
- Không vượt DRM, không giải captcha.

**Sửa kèm.** "Private video. Sign in if you've been granted access" đang bị xếp vào "đã bị xóa"; đổi thành `login` để gợi ý cookie. Thêm mã lỗi `cookieExpired`.

## Ảnh hưởng MCP

| Tool | Đổi |
|---|---|
| `list_video_sites` (mới, tổng 74) | Tìm trang theo tên; trả tên, đã thử thật chưa, có đang hỏng không |
| `get_video_info`, `download_video` | Thêm `use_cookies`; lần đầu với mỗi trang Tabby hỏi trên app (3B); mô tả dặn AI cảnh báo khóa tài khoản và gợi ý tài khoản phụ trước khi tải. Lỗi `login`/`bot` kèm `cookies_saved` để AI biết đã có cookie của trang chưa |
| `MCP_INSTRUCTIONS`, `docs/huong-dan-ghi-chu-ai.md` | Câu dặn của phần 1, nhắc `list_video_sites`, và: **không xin người dùng dán cookie vào chat**, mời họ nhập ở màn Tải video |

AI không đọc và không nhập được cookie. Tổng hướng dẫn phải dưới 4.096 ký tự (test đã giữ).

## Chia việc

DeepSeek đang tạm dừng (chủ dự án, 2026-12-30), nên không có mục `## Task N`.

| Ai | Phần |
|---|---|
| Phiên chính | `src/shared/videos.ts`, `src/main/video-*.ts`, `videos-setup.ts`, `ipc/videos.ts`, `mcp/*`, migration, `yt-dlp.ts`, mọi test viết trước |
| Model rẻ hơn (Sonnet) | Hộp thoại cookie, màn danh sách trang, chữ vi/en, kịch bản e2e, theo test viết sẵn |

## Thứ tự

1. Ảnh mẫu hộp thoại cookie và danh sách trang, chờ duyệt.
2. Phần 1 và 2, rồi phần 3. Một PR, bản minor.
3. Thử trên Windows: video cần đăng nhập thật bằng **tài khoản phụ chủ dự án chọn**, tắt ngang app khi đang tải để chắc không sót file cookie.
4. Ảnh trước và sau, rồi phát hành.

## Xong khi

- Dán cookie đúng thì tải được video cần đăng nhập; cookie sai hoặc hết hạn thì báo đúng nguyên nhân.
- Có test chứng minh: cookie trang khác bị bỏ; file tạm bị xóa khi xong, hủy, lỗi, tắt ngang; giá trị cookie không xuất hiện trong trả lời MCP, nhật ký, lỗi, tham số dòng lệnh.
- AI gặp `bot` không mở trình duyệt và dừng sau một lần thử lại.
