# Tiện ích › Tải video

Chủ dự án, 2027-01-02: "Tạo skill download video from any link" từ [yt-dlp](https://github.com/yt-dlp/yt-dlp), rồi "Anh muốn tích hợp vào Tabby. Coi như là 1 tiện ích trong Tabby", tải được "bằng cách chat trên 1 session bất kì". Chọn **1B 2B**, duyệt ảnh mẫu ("Chốt"). Nhắc thêm: "Nhớ phải cập nhật MCP để AI có thể điều khiển được", "Cần có noti: Trạng thái video, Trạng thái tải tiện ích". Một PR, bản minor. Cho xem ảnh trên app thật trước khi mở PR.

## Bản chốt

1. **Icon Tiện ích** ở cột trái, dưới chuông. Bấm thì thả **bảng 3 cột**, mỗi tiện ích một icon, cuộn được khi nhiều. Chọn icon mới mở tiện ích ở vùng bên phải. Chọn xong, bấm ra ngoài hoặc Esc thì bảng đóng.
2. Màn **Tiện ích** có **hàng tab là các tiện ích đang mở** (icon, tên, nút đóng). Tiện ích đang mở rồi thì chuyển sang tab của nó. Đóng tab cuối thì về trang web.
3. **Lần đầu mở Tải video** thì tải bộ công cụ ngay, hiện loader có phần trăm, dung lượng, thời gian còn lại, nút Hủy. Không hỏi trước.
4. **Tải video**: dán link, xem ảnh bìa, tên, độ dài; chọn MP4 hoặc MP3, chất lượng **480p (mặc định)**, 720p, 1080p, 1440p, 4K kèm dung lượng ước tính (mức video không có thì mờ), phụ đề Việt, Anh. Tải lần lượt từng video.
5. **Playlist**: link video nằm trong playlist chỉ tải một video; muốn tải cả playlist thì hiện số video để chọn.
6. Lưu vào **`Downloads\Tabby`** (2B, để AI dùng tiếp bằng `upload_file`), tên `tiêu đề [mã video].mp4`. Không có ID tài khoản ở đầu vì không thuộc tài khoản nào. Có trong hộp Tải về chung.
7. **Khi lỗi**: cập nhật yt-dlp nightly, thử lại một lần, rồi báo nguyên nhân. Lỗi chắc chắn không tự hết (DRM, cần đăng nhập, video đã xóa) thì báo ngay.
8. **Thông báo** ở chuông và thông báo Windows (khi Tabby không ở trước mặt): video tải xong, video lỗi, tiện ích tải xong, tiện ích tải lỗi. Cả playlist là một thông báo. Dùng chung công tắc "Hiện thông báo Windows".
9. Không vượt DRM. Video cần đăng nhập: **đợt 2** (dùng phiên của tài khoản chọn trong Tabby, chủ dự án đồng ý từng lần, AI không thấy cookie).

## Cách làm

- Không chép code yt-dlp: chạy `yt-dlp.exe` bản nightly do dự án phát hành. Nightly vì README của yt-dlp khuyên: các trang đổi liên tục, bản stable hay cũ.
- **Bộ công cụ** (`src/main/video-kit.ts`) ở `<userData>\video-kit`, khoảng 163 MB tải về: yt-dlp, Deno (yt-dlp cần để tải YouTube), ffmpeg bản `gpl-shared` (95 MB, bản thường 208 MB). Kiểm SHA-256 với file mã của nhà phát hành. Giải nén bằng `tar.exe` có sẵn trong Windows. Không gói vào bộ cài: file cài phải nhỏ.
- **Chạy yt-dlp** (`src/main/video-run.ts`): `spawn` với danh sách tham số, không qua shell; link đứng sau `--`; `--ignore-config`. Dừng thì giết cả cây tiến trình (bản `.exe` chạy hai tiến trình).
- Chỉ nhận link http/https tới máy công khai (`isPublicWebUrl`): AI đưa link nên không để nó gọi vào mạng nhà. yt-dlp tự đi theo chuyển hướng, nên mọi kết nối của nó qua `video-guard.ts` (proxy trên 127.0.0.1, kiểm IP từng chặng, đi tiếp qua proxy HTTP của Windows nếu có).
- File dở nằm ở `Downloads\Tabby\.dang-tai-video` (cùng ổ đĩa), tên cố định; `ffprobe` đọc được mới đổi sang tên thật. Hủy, lỗi, mở lại app thì xóa cả thư mục. Mỗi lần chạy chương trình có thư mục tạm riêng ở `<userData>\video-kit\tmp`, chạy xong thì xóa.
- Bảng `videos` (migration 25), giữ 200 dòng. Link chỉ giữ tới khi tải xong (để thử lại).
- Ảnh bìa lấy ở phiên không cookie, thu nhỏ, lưu trong bảng; giao diện nhận dạng data URL (CSP không đổi).

| File | Việc |
|---|---|
| `src/shared/videos.ts` | Kiểu, kênh IPC, kiểm tra đầu vào |
| `src/main/yt-dlp.ts` | Hàm thuần: tham số, đọc JSON, tiến độ, phân loại lỗi |
| `src/main/video-programs.ts` | Gọi yt-dlp, ffprobe; không chồng với cập nhật |
| `src/main/video-run.ts` | Chạy và dừng tiến trình |
| `src/main/video-guard.ts` | Bộ lọc mạng của yt-dlp |
| `src/main/video-kit.ts` | Tải, kiểm, cập nhật bộ công cụ |
| `src/main/video-store.ts` | Bảng `videos` |
| `src/main/videos.ts` | Hàng đợi, thử lại, nối hộp Tải về |
| `src/main/video-notices.ts` | Chữ của thông báo Windows |
| `src/main/videos-setup.ts` | Nối với Electron |
| `src/main/ipc/videos.ts`, `src/main/mcp/video-tools.ts` | Hai cửa vào |

## Ảnh hưởng MCP

Thêm 6 tool (tổng 73). Theo giới hạn an toàn: không trả cookie, tên đăng nhập; mọi lần gọi có nhật ký; không việc nào không hoàn tác được.

| Tool | Việc |
|---|---|
| `get_video_info` | Tên, độ dài, các mức chất lượng, playlist có bao nhiêu video |
| `download_video` | Tải; cả playlist phải gửi đúng `playlist_count` sau khi hỏi người dùng |
| `list_videos` | Danh sách tải, tiến độ, lỗi, đường dẫn file |
| `wait_for_video` | Chờ xong, tối đa 10 phút mỗi lần |
| `control_video` | Hủy, thử lại, bỏ khỏi danh sách, mở file, mở thư mục |
| `install_video_tools` | Tải bộ công cụ khi máy chưa có; AI phải hỏi người dùng trước |

`list_activity` có thêm video và tiện ích. `MCP_INSTRUCTIONS` và `docs/huong-dan-ghi-chu-ai.md` nói về nhóm tool này.

## Chia việc

Phiên chính làm hết. DeepSeek đang tạm dừng; phần ở `src/main` và `src/shared` gần hết là file chỉ Claude được sửa. Phần giao diện đáng ra giao cho model rẻ hơn (`docs/plans/refactor.md` mục 5) nhưng phiên này không giao; đã báo chủ dự án.

## Đã kiểm tra

- Giao diện viết test trước. Phần lõi viết code trước test (sai quy trình), nên kiểm lại bằng cách cố ý làm hỏng 23 chỗ: test bắt được 17, thêm test cho 6 chỗ còn lại, nay bắt được cả 23.
- `scripts/e2e/tai-video.mjs`: app thật với yt-dlp giả. Chạy tay thêm yt-dlp thật với trang video trên 127.0.0.1: MP4 720p từ HLS, MP3, link không có video.
- **Windows thật** (2027-01-02, chạy từ mã nguồn trên máy chủ dự án, hai lượt): tải bộ công cụ 37 giây; YouTube MP4, MP3, phụ đề; TikTok 3 trên 4 link; Facebook; đọc playlist 47 video; tắt app giữa chừng không sót tiến trình, file dở, mở lại báo lỗi thử lại được.
- **Giới hạn đã biết**: YouTube đòi "xác minh không phải robot" khoảng một nửa số lần hỏi, chạy thẳng `yt-dlp.exe` cũng vậy. Không lách: thử lại đúng một lần rồi báo. Đợt 2 (dùng phiên đăng nhập) là cách giải quyết.
- **Chưa gặp trên Windows**: bấm Hủy giữa chừng với video thật (YouTube chặn trước khi kịp tải). Cùng cách dừng với lúc tắt app.

## Sau review

Rà soát 2027-01-02 (`docs/ra-soat-tai-video.md`) tìm 15 lỗi, chủ dự án chọn sửa hết. Mỗi lỗi có test. Thử lại trên Windows thật cùng ngày: hủy lúc đang tải, lúc ffmpeg đang ghép và lúc chuyển file 1,25 GB sang ổ khác đều không sót gì; tên có `~`, `$OS` đúng; link chuyển hướng vào máy này bị chặn; thông báo lúc khóa PIN không có tên video; qua bộ lọc mạng file 95 MB tải 9,6–9,8 MB/s so với 10,1–10,5 MB/s đi thẳng.

## Review Focus

- Link và tên video là dữ liệu lạ: không thành tham số dòng lệnh, không thành đường dẫn ngoài `Downloads\Tabby`.
- Hủy, tắt app giữa chừng: không sót tiến trình, không sót file dở, dòng đang tải thành lỗi thử lại được.
- Hủy từ hộp Tải về và từ màn Tải video phải như nhau.
