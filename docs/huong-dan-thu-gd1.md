# Hướng dẫn thử giai đoạn 1

Dành cho chủ dự án, chạy trên máy Windows 11. Mỗi phần ứng với một dòng trong mục "Tiêu chí hoàn thành" của `docs/giai-doan-1.md`. Làm xong, anh gửi lại:
- các ô đã đánh dấu;
- file CSV đo RAM;
- lỗi gặp phải, kèm ảnh chụp màn hình nếu có.

Thời gian: khoảng 1–2 buổi. Nên dùng tài khoản thử, không quan trọng: Facebook có thể hỏi xác minh khi nhiều tài khoản đăng nhập từ cùng một máy, và app không lách việc đó.

> App chưa mã hóa gì. **Đừng nhập mật khẩu vào app.** Anh chỉ đăng nhập trên trang web trong tab, phiên được giữ bằng cookie riêng của từng tài khoản.

## Giai đoạn 1 chưa có

Những phần sau **không có** trong bản này, nên không thử. Chúng thuộc giai đoạn 2 trở đi, xem `docs/ke-hoach.md` mục 8.
- Mã PIN 6 số, lưu mật khẩu/2FA đã mã hóa.
- Khóa app bằng PIN.
- Thùng rác có giao diện, khôi phục, chọn nhiều để xóa/khôi phục. Hiện tại xóa là xóa mềm trong dữ liệu, chưa có màn hình khôi phục.
- Tab tự ngủ sau X phút, tự đóng sau Y phút, trần RAM, chế độ luân phiên. Hiện tại chỉ đóng tab bằng tay.
- Chế độ lưới, đồng bộ Google Drive, ký số file cài.
- MCP thao tác trên trang (bấm, gõ, gửi).

## Đối chiếu tiêu chí hoàn thành

Theo `docs/giai-doan-1.md` mục 1. Cột "Kiểm tự động" là phần Claude đã chạy trên máy bằng thư mục dữ liệu tạm và trang thử (không đăng nhập tài khoản thật). Cột "Anh thử" là phần còn lại, cần anh làm theo hướng dẫn này.

| Tiêu chí | Kiểm tự động | Anh thử (mục) |
|---|---|---|
| Cài từ `.exe`, giao diện tiếng Việt, đổi sang tiếng Anh | Có: bản đóng gói chạy được; test i18n | 0, 1 |
| Tạo loại Facebook và Muse | Có: test và e2e | 2 |
| 10 tài khoản Facebook, đăng nhập từng tab | Một phần: e2e cách ly cookie giữa các tài khoản trên trang thử (`scripts/e2e/gd1-dot3-isolation.mjs`) | 3 |
| 10 tab song song, không bị đăng xuất | Một phần: như trên | 3 |
| Tắt app, mở lại vẫn đăng nhập | Một phần: e2e cookie còn sau khi mở lại | 4 |
| Popup "Đăng nhập bằng Google/Facebook" trong đúng tài khoản | Một phần: e2e popup cùng phiên | 5 |
| Đo RAM, xuất CSV | Có: e2e (`gd1-dot5-metrics.mjs`) | 6, gửi CSV |
| Bật MCP, nối Claude, liệt kê, mở 3 tab, đọc chữ; không thấy loại chưa bật | Có: e2e qua HTTP (`gd1-dot6-mcp.mjs`) và qua cầu nối stdio (`gd1-dot8-stdio.mjs`); chưa thử với Claude Desktop thật | 7 |
| Xóa qua Claude phải duyệt, Từ chối thì không xóa, có nhật ký | Có: e2e | 7e |

Chỉ khi anh làm xong và đánh dấu các mục trên với tài khoản thật thì giai đoạn 1 mới coi là xong. Số đo RAM thật (10/20/40 tab, máy 8 GB và 16 GB) sẽ được ghi vào `docs/do-ram-gd1.md`.

## 0. Cài app

1. Mở https://github.com/trantrong810-bz/tabby/releases, tải `Tabby-Setup-<bản mới nhất>.exe`.
2. Chạy file cài. Windows SmartScreen sẽ báo "Windows protected your PC" vì file chưa có chữ ký số: bấm **More info → Run anyway**.
3. Chọn thư mục cài (mặc định `%LOCALAPPDATA%\Programs\Tabby`, không cần quyền admin), bấm Install. Có lối tắt Tabby trên Desktop và Start.
4. Dữ liệu của app nằm ở `%APPDATA%\Tabby`. Gỡ app không xoá thư mục này.

- [ ] Cài xong, mở được app.

## 1. Giao diện và ngôn ngữ

1. Mở app: tiêu đề "Quản lý tài khoản", giao diện tiếng Việt.
2. Góc dưới bên trái, ô **Ngôn ngữ** → English: mọi chữ đổi sang tiếng Anh. Đổi lại Tiếng Việt.
3. Tắt app, mở lại: vẫn giữ ngôn ngữ đã chọn.

- [ ] Giao diện tiếng Việt, đổi được sang tiếng Anh và ngược lại.

## 2. Loại tài khoản và tài khoản

1. Bấm **Thêm loại tài khoản**:
   - Tên loại `Facebook`, Trang chủ `https://www.facebook.com`, bấm Lưu.
   - Làm lại với `Muse`, `https://muse.ai`.
2. Mở **Quản lý tài khoản**, chọn loại Facebook, bấm **Thêm tài khoản** (từ 0.48.0, dấu **+** ở thanh bên mở trình duyệt mới). Nhập Tên hiển thị, ví dụ `FB 01`; Tên đăng nhập không bắt buộc. Lặp lại tới `FB 10`.
3. Gõ vào ô **Tìm theo tên** (thử cả không dấu): danh sách lọc theo tên.
4. Nút **⋯** (Thao tác khác) cạnh mỗi dòng để Sửa hoặc Xóa. Xóa loại sẽ xóa cả tài khoản trong loại, có hỏi lại trước.

- [ ] Tạo được 2 loại và 10 tài khoản Facebook; tìm theo tên được.

## 3. Đăng nhập song song, không đè nhau

1. Bấm `FB 01`: tab mở trang Facebook. Đăng nhập tài khoản thứ nhất ngay trên trang.
2. Lần lượt làm như vậy với `FB 02` … `FB 10`, mỗi tab một tài khoản khác nhau.
3. Bấm qua lại các tab trên thanh tab: mỗi tab vẫn đúng tài khoản của nó, không tab nào bị đăng xuất.
4. Thử thanh địa chỉ: gõ địa chỉ rồi Enter; các nút Lùi, Tiến, Tải lại.
5. Đóng vài tab bằng dấu × trên thanh tab, rồi mở lại tài khoản đó ở Quản lý tài khoản (từ 0.47.0; bản cũ: ở thanh bên): vẫn còn đăng nhập.

- [ ] Mở cả 10 tab cùng lúc, chuyển qua lại, mỗi tab đúng tài khoản, không bị đăng xuất.

## 4. Giữ đăng nhập sau khi tắt app

1. Tắt hẳn app (đóng cửa sổ).
2. Mở lại, bấm vào từng tài khoản.

- [ ] Tất cả vẫn còn đăng nhập.

## 5. Đăng nhập bằng Google/Facebook (popup)

1. Mở một tài khoản Muse. Trên muse.ai, bấm đăng nhập bằng Google (hoặc trang khác có nút "Đăng nhập bằng Facebook/Google").
2. Cửa sổ đăng nhập hiện lên; đăng nhập xong thì quay về đúng tab đó.
3. Mở một tài khoản Muse khác: vẫn chưa đăng nhập (hai tài khoản không dùng chung phiên).

- [ ] Popup mở và đăng nhập trong đúng tài khoản đó.

Nếu Google hay Facebook báo "trình duyệt không được hỗ trợ" hoặc chặn đăng nhập, anh chụp màn hình gửi lại. Đây là rủi ro đã ghi trong kế hoạch.

## 6. Đo RAM và xuất CSV

Làm trên máy 8 GB và, nếu có, máy 16 GB.

1. Bấm **Đo RAM** ở thanh bên. Màn hình hiện:
   - RAM của app, RAM trống của máy, số tab đang mở;
   - bảng RAM của từng tab.

   Số liệu tự cập nhật mỗi 5 giây.
2. Mở 10 tab tài khoản **đã đăng nhập**, để yên 5 phút. Sau đó mở thêm tới 20 tab, rồi 40 tab, mỗi mức để yên 5 phút.
   - Nút **Mở N tab thử** mở nhanh các tài khoản chưa mở, theo thứ tự ở thanh bên. Ô "Số tab thử" nhận từ 1 đến 60.
   - Nếu chưa đủ 40 tài khoản Facebook, có thể thêm vài tài khoản muse.ai.
3. Bấm **Xuất CSV**, chọn nơi lưu. File gồm số đo của 1 giờ gần nhất.
4. Bấm **Quay lại tab** để về màn hình tab.

- [ ] Thấy RAM app và RAM từng tab; xuất được CSV. Gửi lại file CSV cùng cấu hình máy (RAM, CPU).

## 7. MCP: điều khiển app bằng Claude

### 7a. Bật MCP

1. Bấm **MCP cho AI** ở thanh bên.
2. Tích **Bật MCP server**: dòng trạng thái hiện "Đang chạy ở http://127.0.0.1:47821/mcp".
3. Ở mục **Tài khoản agent được thấy**:
   - Bật loại **Facebook**.
   - Để **Muse** tắt, để kiểm tra agent không thấy tài khoản Muse.
   - Có thể tắt riêng từng tài khoản trong loại đã bật.
4. Mã truy cập luôn được che. Bấm **Hiện mã** nếu cần xem; **Tạo mã mới** thì mã cũ hết hiệu lực ngay.

### 7b. Kết nối Claude Desktop

1. Trên màn MCP, ở dòng "Claude Desktop", bấm **Sao chép**. Đoạn cấu hình trỏ vào cầu nối `tabby-mcp.exe` trong thư mục dữ liệu của Tabby, không chứa mã truy cập.
2. Trong Claude Desktop: Settings → Developer → Edit Config, mở file `claude_desktop_config.json`.
   - File còn trống: dán nguyên đoạn vừa sao chép.
   - File đã có `mcpServers`: chỉ thêm mục `"tabby": {...}` vào trong đó.
3. Lưu file, thoát hẳn Claude Desktop (cả ở khay hệ thống), rồi mở lại.
4. **Tabby phải đang mở** và MCP đang bật. Nếu không, Claude Desktop chưa thấy tool nào; mở Tabby lên thì tool hiện ra. Lệnh gọi lúc Tabby tắt báo lỗi kèm cách sửa, ví dụ "Tabby is not running…" hoặc "MCP is turned off…".

### 7c. Kết nối Claude Code (nếu dùng)

1. Ở dòng "Claude Code", bấm **Sao chép**, dán lệnh vào terminal và chạy. Lệnh này có chứa mã truy cập, đừng gửi cho ai.
2. Nếu đã bấm Tạo mã mới, phải sao chép và chạy lại lệnh.

### 7d. Nhờ Claude làm việc

Hỏi Claude, ví dụ:
1. "Liệt kê các tài khoản trong Tabby." Claude chỉ thấy tài khoản Facebook, không thấy Muse.
2. "Mở tab của FB 01, FB 02 và FB 03." Ba tab mở trong app.
3. "Đọc chữ trên tab FB 01 và tóm tắt." Claude chỉ đọc được tab đang hiện trên màn hình; ảnh chụp trang cũng chỉ chụp được tab đang hiện.

- [ ] Claude liệt kê được tài khoản, mở được 3 tab, đọc được chữ trên một tab; không thấy tài khoản Muse.

### 7e. Xóa phải được duyệt, có nhật ký

1. "Xóa tài khoản FB 10." App hiện hộp hỏi: bấm **Từ chối**, tài khoản vẫn còn.
   - Không bấm gì trong 60 giây cũng được tính là Từ chối.
2. Kéo xuống mục **Nhật ký** trên màn MCP, bấm **Tải lại**: thấy mọi lệnh Claude đã gọi, cả lệnh xóa bị từ chối. Tham số nhạy cảm được che.

- [ ] Xóa qua Claude phải chờ duyệt; bấm Từ chối thì không xóa; mọi lệnh có trong nhật ký.

## 8. Cập nhật và "Có gì mới"

Từ bản 0.3.0, app tự hỏi GitHub có bản mới không: 10 giây sau khi mở và cứ mỗi 6 giờ.

1. Khi có bản mới: hiện hộp "Có bản cập nhật x.y.z" kèm ghi chú.
   - **Để sau**: không làm gì.
   - **Cập nhật**: tải về, có thanh phần trăm.
2. Tải xong: bấm **Khởi động lại ngay**, hoặc lần sau tắt app thì bản mới tự cài.
3. Mở lại app: hiện "Có gì mới ở bản x.y.z", một lần duy nhất cho mỗi bản. Dữ liệu và đăng nhập vẫn giữ nguyên.

- [ ] (Khi có bản mới hơn bản đang cài) Cập nhật được, dữ liệu còn nguyên, "Có gì mới" hiện một lần.

## Khi gặp lỗi

- Chụp màn hình và ghi lại các bước đã làm.
- Cho biết bản đang dùng. Bản đang chạy hiện trên màn "Có gì mới", hoặc xem trong Windows: Settings → Apps → Tabby.
- Muốn bắt đầu lại từ đầu: tắt app, đổi tên thư mục `%APPDATA%\Tabby` (đừng xoá, để còn lấy lại được), rồi mở app.
