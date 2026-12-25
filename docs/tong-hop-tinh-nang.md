# Tổng hợp tính năng Tabby (tài liệu nguồn để viết cho người dùng)

Theo bản **0.67.0** (2026-12-26). Đây là dữ liệu gốc để ChatGPT hoặc người khác viết lại thành bài giới thiệu, hướng dẫn hay trang web. Nội dung ghi trạng thái **hiện tại** của app; tính năng cũ đã bỏ thì không nhắc.

## 0. Hướng dẫn cho người viết lại

- Người đọc là người dùng app, không phải lập trình viên. Nói việc họ làm được trước, tên nút sau.
- Giữ đúng tên nút và tên màn trong ngoặc kép, vì đó là chữ hiện trong app.
- Không thêm tính năng, con số hay lời hứa không có trong tài liệu này. Mục 13 là những thứ **chưa có**: không viết như đã có.
- Không viết Tabby giúp "lách", "chống khóa" hay "ẩn danh" tài khoản (lý do ở mục 12).
- Chỗ ghi "(kỹ thuật)" chỉ để hiểu, không đưa nguyên văn vào bài.

**Từ nên dùng**

| Từ | Nghĩa |
|---|---|
| Loại tài khoản | Nhóm theo trang web, ví dụ Facebook, Gmail |
| Tài khoản | Một lần đăng nhập đã lưu trong Tabby, có số ID riêng, ví dụ #12 |
| Trình duyệt riêng | Khung làm việc của một tài khoản, đăng nhập tách hẳn với tài khoản khác. Không phải chế độ ẩn danh |
| Trình duyệt "Trống" | Trình duyệt mới chưa thuộc tài khoản nào |
| Tab | Một trang trong trình duyệt riêng |
| Tên gợi nhớ | Tên tự đặt để dễ nhận ra tài khoản |
| Cookie | Dữ liệu giúp trang web nhớ rằng bạn đã đăng nhập |
| Proxy | Máy trung gian, làm trang web thấy địa chỉ mạng của proxy thay vì của máy bạn |
| MCP | Cách Claude và các AI khác kết nối để điều khiển Tabby |

## 1. Tabby là gì

Tabby là ứng dụng Windows để dùng nhiều tài khoản web cùng lúc trong một cửa sổ. Mỗi tài khoản có trình duyệt riêng nên 10 tài khoản Facebook có thể cùng mở mà không đăng xuất lẫn nhau. Đăng nhập một lần, lần sau mở lại vẫn còn (trừ khi chính trang web bắt đăng nhập lại).

**Hợp với ai:** người quản lý nhiều tài khoản hoặc trang của nhiều khách, người bán hàng trực tin nhắn ở nhiều tài khoản, người dùng nhiều tài khoản AI (Muse, ChatGPT, Claude, Gemini), người muốn giao việc trên web cho AI. *(Nhóm người dùng này do Claude suy ra từ tính năng, chủ dự án cần xác nhận.)*

**Ba điểm chính:**
1. Nhiều tài khoản chạy song song, không lẫn đăng nhập.
2. Quản lý cả danh sách tài khoản, proxy, cookie ở một chỗ.
3. AI có thể làm việc trên các tài khoản, bạn thấy nó đang làm gì và dừng được ngay.

## 2. Cài đặt và cập nhật

- Chạy trên Windows 11, 64-bit. Tải ở https://github.com/trantrong810-bz/tabby/releases, có bản `.exe` (khuyên dùng) và `.msi`, mỗi file khoảng 115 MB.
- Windows có thể cảnh báo "Windows protected your PC" vì file chưa có chữ ký số. Bấm **More info**, rồi **Run anyway**.
- Bản `.exe` tự báo khi có bản mới, tải và cài ngay trong app. Bản `.msi` chỉ báo và đưa nút tải, bạn tự mở file để cài đè. Cả hai cách đều giữ nguyên dữ liệu.
- Xem phiên bản và bấm kiểm tra ở "Cài đặt" › "Cập nhật". Sau khi cập nhật có màn "Có gì mới".
- Giao diện tiếng Việt hoặc tiếng Anh. Bốn kiểu màu: "Hiện đại" (mặc định), "Sáng", "Tối", "Theo Windows". Chọn là đổi ngay.

## 3. Bắt đầu trong 3 bước

1. Bấm **+** cạnh "Trình duyệt riêng" ở thanh bên, chọn loại (ví dụ Facebook) rồi đăng nhập như bình thường.
2. Bấm **"Lưu tài khoản"**. Tabby tạo tài khoản mới kèm đăng nhập, tự nhận loại theo trang web.
3. Lần sau mở "Quản lý tài khoản", bấm chuột phải vào tài khoản, chọn **"Đi tới"**. Hoặc bấm **Ctrl+K** rồi gõ tên.

Có sẵn 7 loại: Facebook, Muse, Gmail, ChatGPT, Claude, Gemini, YouTube. Thêm trang bất kỳ bằng cách nhập tên và địa chỉ trang chủ ở "Quản lý tài khoản" › "Loại tài khoản"; icon tự lấy từ trang, hoặc tự chọn icon, màu, ảnh.

## 4. Trình duyệt riêng cho từng tài khoản

**Lợi ích:** chuyển qua lại giữa các tài khoản mà không phải đăng xuất, đăng nhập.

- Thanh bên liệt kê các trình duyệt đang mở, đánh số. Nhấp đúp để chuyển sang; chuột phải có "Tới quản lý tài khoản", "Đi tới", "Đóng", "Bật luôn chạy". Dòng nền xanh là trình duyệt đang xem, viền xanh là dòng đang chọn.
- Ô chọn tài khoản cạnh thanh địa chỉ: đổi sang tài khoản khác tại chỗ, tài khoản cũ không bị đăng xuất. Nếu việc đổi làm đóng các tab phụ thì app hỏi trước.
- Mỗi tài khoản mở tối đa 10 tab. Link mở tab mới vẫn dùng đúng tài khoản đó. Tab trang chủ luôn ở đầu, không đóng và không đổi địa chỉ được.
- Trình duyệt "Trống": đăng nhập trước, lưu thành tài khoản sau. Có tab chưa lưu thì app hỏi trước khi đóng; tắt app rồi mở lại vẫn còn.
- Khi không mở tài khoản nào, app hiện màn chào với 3 bước bắt đầu.

**Dùng quen tay như Chrome:** ô địa chỉ gõ chữ là tìm Google và có gợi ý, tìm chữ trong trang, phóng to thu nhỏ, xem video toàn màn hình, mở lại tab vừa đóng.

| Phím | Việc |
|---|---|
| Ctrl+K | Tìm nhanh tài khoản hoặc lệnh |
| Ctrl+T / Ctrl+W | Mở tab mới / đóng tab |
| Ctrl+Shift+T | Mở lại tab vừa đóng |
| Ctrl+Tab / Ctrl+Shift+Tab | Tab sau / tab trước |
| Ctrl+1 đến Ctrl+8, Ctrl+9 | Tới tab theo thứ tự, tab cuối |
| Ctrl+F | Tìm chữ trong trang |
| Ctrl+L, F6 hoặc Alt+D | Nhảy vào ô địa chỉ |
| Alt+← / Alt+→ | Lùi / tiến |
| F5 hoặc Ctrl+R; Ctrl+Shift+R | Tải lại; tải lại từ đầu |
| Alt+Home | Về trang chủ |
| Ctrl + lăn chuột, Ctrl+0 | Phóng to thu nhỏ, về 100% |

**File tải về** từ mọi tài khoản tự vào thư mục `Downloads\Tabby`, tên bắt đầu bằng ID tài khoản (ví dụ `12_hoadon.pdf`). Một danh sách chung để tạm dừng, tiếp tục, hủy, mở file. File chạy được như `.exe` thì app hỏi lại trước khi mở.

## 5. Quản lý tài khoản

**Lợi ích:** một bảng cho mọi tài khoản, sửa hàng loạt thay vì từng cái. Đã thử danh sách 1000 tài khoản.

- Mỗi tài khoản lưu được tên gợi nhớ, tên đăng nhập, mật khẩu, mã 2FA, ghi chú, nhãn, proxy. Để trống tên thì app tự đặt tên một con vật, không trùng.
- Tìm và lọc theo trạng thái, loại, proxy, có hay không có cookie, tên đăng nhập, ghi chú. Sắp xếp theo cột, chọn cột muốn xem, kéo đổi độ rộng.
- Chọn nhiều hàng như chọn file trong Windows (Ctrl, Shift, Ctrl+A). Chuột phải là thấy mọi thao tác, áp dụng cho cả nhóm.
- Nhấp đúp hoặc F2 để sửa ngay trong ô.
- "Bật" chạy tài khoản ở nền mà vẫn ở lại bảng; "Đi tới" thì mở và chuyển sang tài khoản đó.
- Nút **"Đăng nhập"** trên thanh công cụ: chép tên đăng nhập, mật khẩu, mã 2FA đang có hiệu lực. Thứ đã chép tự xóa khỏi bộ nhớ tạm sau 30 giây.
- **Nhập nhiều tài khoản** từ Excel hoặc CSV: có file mẫu, app báo dòng lỗi và dòng trùng trước khi nhập. Tối đa 5000 dòng mỗi lần.
- **Xuất CSV** để cất hoặc chuyển máy, nhập lại được. File có mật khẩu và cookie ở dạng đọc được nên phải giữ kỹ; không có mã 2FA, nhãn, proxy.
- Xóa thì vào **Thùng rác**: có nút "Hoàn tác" vài giây và khôi phục được sau đó. Chỉ "Xóa vĩnh viễn" mới mất hẳn.

## 6. Tiết kiệm RAM

**Lợi ích:** mở nhiều tài khoản mà máy đỡ nặng.

- Tab không dùng 20 phút thì ngủ, 60 phút thì đóng để trả RAM. Vẫn giữ đăng nhập, bấm vào là dùng tiếp. Chỉnh được chung hoặc riêng từng tài khoản.
- Tab đang ngủ hoặc đã đóng **không nhận tin nhắn**. Tài khoản cần trực tin thì bật **"Luôn chạy"**: không bị ngủ, tự mở khi mở app.
- App có mức RAM tối đa (mặc định 50% RAM của máy, chỉnh 10–90%). Vượt mức thì đóng tab lâu không dùng trước.
- Khi riêng các tài khoản "Luôn chạy" đã vượt mức, app cho chúng lần lượt chạy để nhận tin (mặc định đổi lượt mỗi 5 phút), nên tin có thể đến chậm vài phút.
- "Cài đặt" › "Đo RAM" cho xem từng tab tốn bao nhiêu.

Không có giới hạn cứng về số tài khoản mở cùng lúc; giới hạn thật là RAM của máy. Chưa có số đo RAM trên máy thật để công bố.

## 7. Proxy cho từng tài khoản

**Lợi ích:** mỗi tài khoản đi qua một đường mạng cố định do bạn chọn.

- "Quản lý proxy" giữ danh sách dùng chung (HTTP, HTTPS, SOCKS5). Thêm từng cái, dán nhiều dòng, nhập hoặc xuất file.
- Gắn proxy trong hộp sửa tài khoản, sửa hàng loạt, hoặc chọn ngay trên thanh công cụ của trình duyệt.
- Chấm màu cạnh tên proxy: xanh là hoạt động, đỏ là không kết nối được, xám là chưa kiểm tra. Kiểm tra cho biết địa chỉ IP ra ngoài và độ trễ.
- **Proxy hỏng thì trang dừng lại và báo lỗi, không tự chuyển sang mạng thật của máy.**
- Trình duyệt "Trống" vừa mở tải trang đầu tiên bằng mạng thật, cho tới khi bạn chọn proxy.
- Tabby không bán, không cấp proxy và không tự đổi IP.

## 8. Cookie

**Dành cho người dùng nâng cao.** Mang đăng nhập đang có từ trình duyệt khác vào Tabby, hoặc ngược lại.

- Xem, tìm, lọc, thêm, sửa, xóa cookie của từng tài khoản; xóa nhầm có "Hoàn tác".
- Nhập từ tiện ích Cookie-Editor, EditThisCookie hoặc file `cookies.txt`. Xuất ra các dạng đó.
- Cookie đăng nhập có giá trị như mật khẩu: không gửi cho người khác.

## 9. Thông báo và cảnh báo

**Lợi ích:** biết ngay ai vừa đổi gì và tài khoản nào cần xử lý.

- Chuông ở cột trái ghi mọi lần thêm, sửa, xóa tài khoản, proxy, cookie, và ghi rõ **bạn** hay **AI** làm. Giữ 90 ngày, tìm và lọc được. Xem riêng lịch sử một tài khoản bằng chuột phải › "Xem lịch sử".
- Nhóm **"Cần xử lý"** ở đầu bảng, kèm thông báo Windows (tắt được):
  - Proxy bị lỗi. App tự kiểm tra 15 phút một lần với tài khoản đang mở.
  - Proxy sắp hết hạn, báo trước 3 ngày và 1 ngày, nếu bạn đã nhập ngày hết hạn.
  - Tài khoản Facebook, Gmail, YouTube bị đăng xuất. Loại khác chưa có.
- Xử lý xong thì cảnh báo tự mất.

## 10. Để AI làm việc trong Tabby

**Lợi ích:** nhờ Claude hoặc AI khác làm việc trên đúng tài khoản bạn chỉ định, bằng lời nói thường.

Ví dụ lời nhờ:
- "Mở tài khoản Muse số 12, tạo video một con mèo bay qua thành phố lúc hoàng hôn, xong thì tải về."
- "Tóm tắt tin nhắn mới ở tài khoản Facebook #3, chưa trả lời."
- "Thêm 5 proxy này và gắn cho các tài khoản Gmail."

**AI làm được:** mở tab, đọc trang, bấm, gõ, cuộn, tải file lên và tải về; thêm, sửa tài khoản, proxy; dọn vào Thùng rác và khôi phục.

**Kết nối:** Claude Code, Claude Desktop, GPT (Codex), Grok (Grok Build). Vào "Cài đặt" › "MCP cho AI", chọn AI, chép lệnh có sẵn. ChatGPT và Grok bản web **không** kết nối được. Kết nối bật sẵn, tắt được bất cứ lúc nào; AI chỉ vào được khi bạn đã nối nó.

**Bạn luôn kiểm soát:**
- Chỗ AI đang dùng có hình robot và màu cam: ở thanh bên, trên tab, viền quanh trang, bảng nổi góc phải ghi AI đang làm gì.
- Nút **"Dừng AI"** cho một tab hoặc mọi tab. AI không tự bật lại được.
- Chọn AI được dùng tài khoản nào bằng cột "Cho AI sử dụng (MCP)". Mặc định mọi tài khoản đều được tích. Có thể để AI chỉ xem, không bấm.
- App không đưa mật khẩu, mã 2FA, cookie, tên đăng nhập đã lưu cho AI. **Ngoại lệ:** nếu trang web đang hiện tên đăng nhập thì AI thấy trong ảnh chụp trang. AI đọc được ghi chú và nhãn, nên đừng ghi mật khẩu vào đó.
- Việc không hoàn tác được (xóa vĩnh viễn, xóa proxy, xóa cookie, mở file chạy được) phải được bạn cho phép trên app; 60 giây không trả lời thì coi như từ chối.
- "Nhật ký" ghi mọi lệnh AI gọi, giữ 90 ngày.
- Mỗi loại có ô "Ghi chú cho AI" để dặn cách làm, ví dụ "không bấm Đăng khi tôi chưa duyệt".

AI chỉ tải lên được file nằm trong `Downloads\Tabby`. Chưa làm được việc trong khung nhúng của trang và kéo thả.

## 11. Theo dõi tài khoản Muse

**Dành cho người dùng muse.ai.** Xem ở "Quản lý tài khoản", không phải mở từng tài khoản.

- "Hạn mức": đã dùng bao nhiêu phần trăm của tuần, còn bao nhiêu token bổ sung, ngày đặt lại. Thanh vàng là còn dưới 20%, đỏ là hết tuần.
- "Video hôm nay": số video và tổng độ dài, ví dụ `2 / 0:06`.
- "Tác vụ": hôm nay gửi bao nhiêu yêu cầu tạo video, bao nhiêu yêu cầu đã có video.
- Tự cập nhật khi mở app; tài khoản đang mở thì video đọc lại mỗi 5 phút, hạn mức mỗi 30 phút. Có nút đọc lại ngay.
- Số đếm có thể lệch khi có chat cũ nằm sâu hoặc câu viết khác thường. Chưa đối chiếu đủ với dữ liệu thật.

## 12. Bảo mật và những điều cần nói thẳng

- Danh sách tài khoản, mật khẩu, cookie nằm trên máy bạn; Tabby không có máy chủ riêng để gửi lên. Trang web bạn mở, Google (gợi ý khi gõ ô địa chỉ), dịch vụ xem IP (khi kiểm tra proxy), GitHub (khi tìm bản mới), proxy và AI bạn đã nối vẫn nhận phần dữ liệu cần cho việc của chúng.
- Mật khẩu, mã 2FA, mật khẩu proxy được mã hóa trên máy.
- **Mã PIN 6 số là tùy chọn, mặc định tắt.** Khi tắt, ai mở được tài khoản Windows của bạn là mở được Tabby. Máy dùng chung thì nên bật ở "Cài đặt" › "Bảo mật".
- Khi bật PIN: app khóa bằng nút "Khóa app", khi khóa màn hình Windows, hoặc sau 15 phút không dùng (chỉnh được). Tab vẫn chạy và nhận tin trong lúc khóa, AI thì bị chặn. Sai 5 lần phải chờ. Lúc đang khóa còn mở được bằng 3 tên đăng nhập đã lưu, tắt được cách này.
- **Quên PIN thì không lấy lại được mật khẩu và mã 2FA đã lưu.**
- Tabby chỉ tách đăng nhập, giống nhiều hồ sơ Chrome. Không giả thông tin thiết bị để che giấu, không xoay IP, không giúp lách quy định của trang web. Các trang có thể giới hạn số tài khoản mỗi người hoặc hỏi xác minh; người dùng tự chịu trách nhiệm theo điều khoản của từng trang, kể cả khi để AI thao tác.
- (kỹ thuật) Ngoại lệ duy nhất: riêng trang đăng nhập Google, Tabby xưng là Firefox để Google cho đăng nhập.

## 13. Chưa có, không được viết như đã có

- Đồng bộ giữa nhiều máy qua Google Drive; sao lưu toàn bộ.
- Xem 4–9 tài khoản cùng lúc dạng lưới.
- Số tin nhắn chưa đọc và thông báo Windows khi có tin nhắn mới.
- Trang web dùng camera, micro, vị trí, thông báo: đang bị chặn hết, nên không gọi video được.
- Bản cho macOS, Linux, điện thoại.
- File cài có chữ ký số.

## 14. Câu hỏi hay gặp

- **Khác gì mở nhiều hồ sơ Chrome?** Mọi tài khoản ở một cửa sổ, có bảng quản lý, tự cho tab ngủ, proxy từng tài khoản, và AI làm việc được.
- **Tắt app có mất đăng nhập không?** Không, trừ khi trang web tự bắt đăng nhập lại.
- **Tắt app có nhận tin không?** Không. App phải đang mở, và tài khoản cần trực nên bật "Luôn chạy".
- **Có cần biết proxy, cookie, MCP không?** Không. Dùng nhiều tài khoản thì chỉ cần mục 3 và 4.
- **Chuyển sang máy khác thế nào?** Xuất CSV rồi nhập ở máy mới. File không có mã 2FA, nhãn và proxy nên phải đặt lại, và trang web có thể hỏi xác minh.

## 15. Nguồn trong repo

| Phần | Tài liệu |
|---|---|
| Thay đổi theo từng bản | `RELEASE_NOTES.md` |
| Quyết định sản phẩm, phạm vi | `docs/quyet-dinh.md`, `docs/ke-hoach.md` |
| Việc chưa làm | `docs/to-do.md` |
| Trình duyệt riêng, phím tắt | `docs/plans/trinh-duyet-rieng.md`, `thanh-ben-danh-sach.md`, `phim-tat-chrome.md`, `phim-tat-dieu-huong.md` |
| Tài khoản, nhập xuất, cookie | `docs/plans/hop-them-tai-khoan.md`, `nhap-tai-khoan.md`, `xuat-tai-khoan.md`, `hop-cookie-chon-dong.md` |
| Proxy, thông báo, cảnh báo | `docs/plans/proxy-dot-1.md`, `proxy-moi-trinh-duyet.md`, `chuong-thong-bao.md`, `canh-bao.md` |
| AI và Muse | `docs/huong-dan-ghi-chu-ai.md`, `docs/huong-dan-muse-ai.md`, `docs/plans/mcp-toan-quyen.md`, `dau-hieu-ai.md`, `theo-doi-muse.md` |
| PIN, RAM | `docs/plans/pin-tuy-chon-dot-1.md`, `docs/huong-dan-thu-gd2.md` |
| Chữ hiện trong app | `src/renderer/src/i18n/vi.json` |
