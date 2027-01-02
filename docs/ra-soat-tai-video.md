# Review tiện ích Tải video (PR 140)

Ngày 2027-01-02, bản được review: commit `f6c820e` của nhánh `feat/tien-ich-tai-video`.

**Kết luận lúc rà soát: chưa nên merge**, có 7 lỗi nặng (nhóm A) và 8 lỗi nhẹ hơn (nhóm B). Chủ dự án chọn sửa cả 15 lỗi; đã sửa trong cùng PR, mỗi lỗi có test.

## Đã kiểm tra gì

| Việc | Kết quả |
|---|---|
| lint, typecheck, build, `deepseek:check` | Đạt |
| Test | 2.503 đạt, 7 bỏ qua |
| E2E trên cloud | 24/24 kịch bản đạt |
| CI của PR | Mục "Check" đỏ ở bước Release check; commit `chore(release)` chưa chạy, PR ghi là chờ duyệt |
| Giao diện | Xem ở 1280 và 900, ba theme, tiếng Việt: không vỡ bố cục. Tiếng Anh chỉ so đủ khóa dịch, chưa chụp |
| Windows thật | Bộ công cụ tải và hủy được. YouTube (MP4, MP3, playlist 6 video), Facebook, TikTok đều có video tải được. MCP chạy đúng |

Trên Windows, YouTube có lúc đòi xác minh robot. Playlist 6 video lần đầu xong 4, lần hai xong đủ 6.

## A. Nên sửa trước khi merge

### A1. File hỏng vẫn báo "Xong"
- **Thấy trên Windows:** một video TikTok trả về 20 byte rác, app vẫn báo xong và để lại file .mp4 20 byte. Thử 2 lần đều vậy. Ước tính ban đầu là 2,9 MB.
- **Nguyên nhân:** `src/main/videos.ts` (`attempt`) chỉ xem file có tồn tại hay không.
- **Sửa:** kiểm file bằng `ffprobe` (đã có trong bộ công cụ): phải đọc được hình hoặc tiếng. Không đọc được thì xóa file và báo lỗi.

### A2. Hủy lúc đang chép sang ổ khác để lại video hỏng
- **Thấy trên Windows:** 4/4 lần hủy, file mang tên cuối cùng vẫn nằm ở thư mục tải. Dung lượng trông đủ nhưng nội dung thiếu.
- **Khi nào gặp:** thư mục Downloads nằm khác ổ với dữ liệu của Tabby (ổ C:).
- **Sửa:** đặt thư mục tạm cùng ổ với thư mục tải, rồi đổi tên khi xong; hủy hoặc lỗi thì xóa cả file đích và phụ đề.

### A3. Tên video có `~` ở đầu hoặc có `$TÊN` thì báo lỗi
- **Thấy trên Windows:** `~Lofi~ beats` bị ghi ra `C:\Users\...` và lỗi quyền. `Gia $OS` tải xong với tên khác nhưng app báo lỗi, file bị bỏ lại.
- **Nguyên nhân:** tên video được đưa vào `--output`, yt-dlp hiểu `~` và `$` là thư mục người dùng và biến môi trường (`src/main/yt-dlp.ts`, `downloadArgs`).
- **Sửa:** cho yt-dlp ghi bằng tên cố định (số của lượt tải) trong thư mục tạm, Tabby tự đổi sang tên thật.

### A4. Bài đăng có nhiều video thì các lượt tải giống hệt nhau
- **Tái hiện bằng test:** bài có 3 video tạo 3 lượt tải cùng một link, không lượt nào chỉ rõ video thứ mấy. Kiểm với yt-dlp thật: các video trong một bài đều mang link của cả bài.
- **Hậu quả (suy từ code):** ra 3 file cùng một video. Chưa thử với bài Instagram thật.
- **Sửa:** lưu số thứ tự và truyền `--playlist-items <n>` khi các video chung link.

### A5. YouTube tạm giới hạn lượt tải nhưng app báo "Video đã bị xóa"
- **Tái hiện bằng test** với đúng câu lỗi trong mã nguồn yt-dlp. App coi là lỗi vĩnh viễn nên không thử lại; các video còn lại của playlist cũng có thể báo sai như vậy.
- **Sửa:** nhận ra `rate-limited` và `try again later` trước mẫu "video unavailable", ghi lý do "trang đang giới hạn, thử lại sau".

### A6. Cập nhật yt-dlp có thể làm mất bản đang dùng
- **Tái hiện bằng test:** bước đổi tên thất bại (ví dụ phần mềm diệt virus đang giữ file) thì bản cũ đã bị xóa, không tải được nữa cho tới khi cài lại công cụ.
- **Thấy trên Windows:** cập nhật lúc yt-dlp đang chạy thì thất bại và mất file mã `sha256`. Theo code, lần sau sẽ tải lại 23 MB dù không có bản mới. yt-dlp vẫn còn dùng được.
- **Sửa:** chờ yt-dlp dừng, đổi tên bản cũ sang một bên, đưa bản mới vào, hỏng thì trả bản cũ về (`src/main/video-kit.ts`, `fetchTool`).

### A7. Link vẫn có thể dẫn vào mạng nhà
- Kế hoạch ghi là phải chặn. App chỉ xem chữ của link đầu tiên.
- **Tái hiện:** yt-dlp thật đi theo chuyển hướng tới địa chỉ nội bộ và tải file ở đó. Ba link `localhost.`, `nas.lan`, `router.home.arpa` lọt qua bộ lọc. Link `127.0.0.1` và `192.168.x.x` bị chặn đúng.
- **Sửa:** tra địa chỉ IP rồi mới cho qua, và cho yt-dlp đi qua một proxy nhỏ trong Tabby để kiểm từng chặng.

## B. Nên sửa, nhẹ hơn

| Mã | Lỗi | Bằng chứng | Sửa |
|---|---|---|---|
| B1 | Thông báo Windows hiện tên video khi Tabby đang khóa PIN | Thấy trên Windows | Đang khóa thì chỉ ghi "Đã tải xong video" |
| B2 | Thử lại video đầu của playlist thì báo lại cả playlist | Test | Mỗi lần thử lại dùng số nhóm mới |
| B3 | Playlist trên 200 video: thêm video khác lúc đang tải thì mất các dòng cũ, kể cả dòng lỗi | Test | Không xóa dòng của nhóm còn đang tải |
| B4 | Playlist trên 500 video bị cắt còn 500 mà không báo | Đọc code | Ghi "500 video đầu trong N" ở app và MCP |
| B5 | Playlist đọc quá chậm thì không tải được cả video lẻ | Test | Cho phần playlist giới hạn giờ riêng |
| B6 | Chọn phụ đề tiếng Anh bỏ qua `en-US`, `en-GB`, lấy bản máy tạo hoặc không có | yt-dlp thật, dữ liệu giả | Nhận cả mã vùng, ưu tiên bản người viết |
| B7 | Mỗi lần hủy để lại khoảng 30 MB trong thư mục tạm của Windows | Thấy trên Windows | Đặt thư mục tạm riêng cho yt-dlp và dọn sau mỗi lượt |
| B8 | Màn tải lần đầu thiếu số phần trăm đã chốt ở điểm 3 | Ảnh chụp | Thêm phần trăm cạnh dung lượng |

Lúc sửa thấy thêm **B9**: app không hiện bước "đang ghép", vì yt-dlp báo bước này ở stderr còn app chỉ đọc stdout. Đã sửa.

## C. Cần biết

- **Mã SHA-256 nằm cùng nguồn với file tải.** Nó chống file hỏng, không chống được trường hợp tài khoản GitHub của nhà phát hành bị chiếm. Chấp nhận được nếu tin yt-dlp, Deno và bản ffmpeg của yt-dlp. Muốn chặt hơn thì kiểm thêm chữ ký của yt-dlp.
- **Cửa sổ thu nhỏ có thể không có thông báo.** App thử chưa từng ở phía trước màn hình nên chưa kết luận được, cần thử tay một lần.
- **Chưa thử:** hủy đúng lúc ffmpeg đang ghép, Instagram thật, cài bằng bộ cài.
- **Ngoài PR này:** app khóa lúc cửa sổ đang ẩn thì cửa sổ tự hiện lại (`ready-to-show` trong `app-window.ts`). Nên ghi vào to-do.

## Phần làm tốt

- Link không đi qua shell và luôn đứng sau `--`; hủy thường và tắt app không sót tiến trình hay file dở.
- MCP không trả thông tin đăng nhập; tải cả playlist phải có đúng số video.
- Biến môi trường để thử không có tác dụng ở bản đã đóng gói.
