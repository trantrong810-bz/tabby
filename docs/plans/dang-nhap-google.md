# Đăng nhập Google cho mọi loại tài khoản

Chủ dự án 2026-12-25: đăng nhập Gmail báo "This browser or app may not be secure"; "Áp dụng cách này cho tất cả các loại tài khoản"; chọn "Làm bản thử, anh thử trước": đăng nhập Gmail thật được thì mới merge, chung bản với chấm proxy.

## Nguyên nhân tìm được

Cách U2 (xưng Firefox ở `accounts.google.com`, 2026-12-21) vốn chạy cho mọi loại, nhưng hở ba chỗ:

1. Thiếu `Page.enable` nên script bỏ `navigator.userAgentData` không chạy: trang luôn thấy dấu hiệu của Chrome.
2. Chỉ nghe `did-start-navigation`: trang tự chuyển (302) sang trang đăng nhập thì không bật giả lập.
3. Khi đã nghe cả chuyển hướng, Chromium giữ lệnh giả lập tới lúc trang mới mở xong, tức là quá trễ.

Chưa chứng minh được đây là toàn bộ lý do Google chặn; phải đăng nhập thật mới biết.

## Cách sửa

Ở `src/main/google-signin.ts` và `src/main/partitions.ts`, xét theo địa chỉ, không theo loại tài khoản:

- Bật `Page` trước khi thêm script; nghe cả `did-redirect-navigation`.
- Yêu cầu tải trang đăng nhập (khung chính) phải qua `admitSignIn`: trang đã xưng Firefox thì gửi; lệnh còn bị giữ thì dừng lần tải đó, chờ lệnh có hiệu lực rồi mở lại đúng địa chỉ. Yêu cầu POST không mở lại được nên cứ gửi.
- Vẫn chỉ ở trang đăng nhập Google; rời trang thì gỡ. Không đổi trang đăng nhập của Facebook hay web khác.

## Ảnh hưởng MCP

Không tool nào đổi: chỉ đổi cách trang đăng nhập Google được tải.

## Chia việc

| Phần | Ai |
| --- | --- |
| `google-signin.ts`, `partitions.ts` (file chỉ Claude sửa), test, khung e2e | Claude |
| Task 1: thêm ca cửa sổ bật lên tự chuyển hướng vào e2e | DeepSeek |

## Task 1: Ca cửa sổ bật lên trong e2e

Sửa `scripts/e2e/dang-nhap-google.mjs`. Giữ nguyên mọi ca và chú thích đang có, cách in kết quả và mã thoát.

- Trang máy chủ giả: tiêu đề thêm phần cuối `|opener` hoặc `|no-opener` theo `window.opener`. Các hằng `FIREFOX`, `CHROME` khớp với tab thường (`no-opener`); thêm hằng `POPUP` cho trang đăng nhập trong cửa sổ bật lên (`Firefox|Firefox|no-hints|opener`). Ca "Sign in with Google" popup đang có dùng `POPUP`.
- Thêm một ca cho mỗi loại: cửa sổ bật lên mở `/redirect?to=<SIGN_IN>` của chính trang đó rồi máy chủ mới chuyển sang trang đăng nhập (ChatGPT, Claude làm vậy); tên ca `${type.name}: popup redirected to Google`, kỳ vọng `POPUP`.
- Hai ca popup không được đọc nhầm cửa sổ của nhau: trước mỗi ca popup, đóng mọi cửa sổ bật lên còn mở bằng `BrowserWindow.getAllWindows()` trong `app.evaluate` (cửa sổ chính của app là cửa sổ có id nhỏ nhất, không được đóng). `titleOf` ở ca popup chỉ tìm trong webContents của cửa sổ bật lên.
