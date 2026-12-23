# Hướng dẫn thử giai đoạn 2

Dành cho chủ dự án, chạy trên máy Windows 11 với bản mới nhất trên GitHub Releases (từ 0.14.0). Mỗi phần ứng với một dòng trong mục "Tiêu chí hoàn thành" của `docs/giai-doan-2.md`. Làm xong, anh gửi lại:
- các ô đã đánh dấu;
- file CSV đo RAM (mục 6);
- lỗi gặp phải, kèm ảnh chụp màn hình nếu có.

Thời gian: khoảng 1 buổi, sau đó dùng thật 1 tuần (mục 9). Nên dùng tài khoản thử trước. Facebook có thể hỏi xác minh khi nhiều tài khoản đăng nhập từ cùng một máy; app không lách việc đó.

## Giai đoạn 2 chưa có

Không thử các phần sau, chúng đã hoãn hoặc thuộc giai đoạn sau (`docs/to-do.md`, `docs/ke-hoach.md`):
- Chế độ lưới 4–9 ô (hoãn).
- Thông báo Windows, số tin chưa đọc, hỏi quyền camera/micro/thông báo theo tài khoản (hoãn). Hiện trang web không xin được các quyền này.
- Đồng bộ Google Drive, sao lưu, ký số file cài, MCP thao tác trên trang.

## Đối chiếu tiêu chí hoàn thành

Cột "Kiểm tự động" là phần Claude đã chạy bằng thư mục dữ liệu tạm và trang thử (không đăng nhập tài khoản thật), trên Linux. Cột "Anh thử" là phần còn lại.

| Tiêu chí | Kiểm tự động | Anh thử (mục) |
|---|---|---|
| Mở app phải nhập mã PIN 6 số; mật khẩu, 2FA, token MCP lưu mã hóa | Có: unit test, e2e `gd2-dot1-vault.mjs` | 1, 2 |
| Khóa tạm bằng PIN | Có: e2e `gd2-dot2-pin.mjs` | 3 |
| Quản lý 1000 tài khoản: tìm, Thùng rác, chọn nhiều, kéo thả | Có: e2e `gd2-dot3-trash.mjs` (1000 tài khoản thử) | 4 |
| 20–40 tài khoản "luôn chạy" nhận tin trên máy 16 GB; máy 8 GB luân phiên không treo | Một phần: e2e `gd2-dot4-lifecycle.mjs`, `gd2-dot4-freeze.mjs` (RAM máy giả lập) | 5, 6 |
| Tải file vào `Downloads\Tabby` | Có: e2e `gd2-dot6-downloads.mjs` | 7 |
| Nhật ký MCP chỉ giữ 90 ngày | Có: unit test | 8 |
| Dùng thật 1 tuần không mất phiên, không mất dữ liệu | Không tự động được | 9 |

## 0. Cài bản mới

1. Mở https://github.com/trantrong810-bz/tabby/releases, tải `Tabby-Setup-<bản mới nhất>.exe` (hoặc `.msi`).
2. Windows SmartScreen báo "Windows protected your PC" vì file chưa ký số: bấm **More info → Run anyway**.
3. Bản `.exe` đã cài thì app tự báo có bản mới; bấm Cập nhật.

- [ ] Cài xong, mở được app, màn "Có gì mới" hiện đúng bản.

## 1. Mã PIN

App chỉ có một mật khẩu là **mã PIN 6 số** (không có mật khẩu chính). Nếu máy đã cài bản cũ, mật khẩu chính 6 số cũ giờ là mã PIN.

1. Lần đầu mở: hộp **Đặt mã PIN** (ổ khóa, "Mã PIN gồm đúng 6 chữ số", 6 ô số, không có nút Hủy). Nhập 6 số, Tiếp tục, nhập lại, **Mở ứng dụng**. Thử dán 6 số vào ô đầu: điền đủ 6 ô.
2. Tắt app, mở lại: hộp **Nhập mã PIN**. Nhập sai 5 lần liên tiếp: phải chờ 1 phút. Tắt mở lại app: vẫn phải chờ (bộ đếm không mất).
3. Cài đặt (bánh răng ở chân thanh bên) → **Bảo mật** → **Đổi mã PIN**: nhập PIN hiện tại, PIN mới, nhập lại PIN mới. Tắt mở lại, PIN mới dùng được, cũ thì không.
4. Bảo mật → "Tự khóa khi máy không dùng": đặt 1 phút, để máy yên 1 phút: app khóa. Đặt lại 15.
5. Bấm **Win+L** rồi đăng nhập Windows lại: app đã khóa.

- [ ] Đặt PIN, chờ khi sai nhiều lần, đổi PIN, tự khóa đều đúng.

## 2. Mật khẩu và 2FA của tài khoản

1. Sửa một tài khoản (nút "…" ở dòng tài khoản → Sửa): nhập Mật khẩu, Khóa 2FA (chuỗi base32 hoặc link `otpauth://`), Ghi chú, Nhãn. Lưu.
2. Mở tab tài khoản đó: dưới thanh địa chỉ có nút **Chép tên đăng nhập**, **Chép mật khẩu**, **Chép mã 2FA** và mã 6 số đổi mỗi 30 giây. So mã với ứng dụng Authenticator trên điện thoại: phải giống.
3. Chép mật khẩu, dán vào Notepad: được. Chờ 30 giây, dán lại: clipboard đã bị xóa.
4. Mở lại hộp Sửa: ô mật khẩu trống, chỉ báo "Đã lưu mật khẩu" (giao diện không bao giờ thấy mật khẩu).

- [ ] Mật khẩu, 2FA chép được, mã 2FA khớp điện thoại, clipboard tự xóa.

## 3. Khóa tạm

1. Bấm nút **Khóa app** (ổ khóa ở chân thanh bên): hộp **Nhập mã PIN**, có dòng "các tab vẫn chạy". Nhờ ai nhắn tin Facebook lúc này, mở khóa xong tin đã có.
2. Mở bằng PIN. Khóa lại, chọn "Mở bằng 3 tên đăng nhập" (cần ít nhất 3 tài khoản có tên đăng nhập khác nhau): nhập 3 tên, mở được.
3. Khóa lại, nhập sai 5 lần (PIN sai và tên sai cộng dồn): phải chờ 1 phút, các tab vẫn chạy; hết giờ nhập PIN đúng thì mở được.
5. Bảo mật → tắt "Cho mở khóa tạm bằng 3 tên đăng nhập": màn khóa tạm không còn cách mở bằng tên.

- [ ] Khóa tạm, mở bằng PIN, 3 tên đăng nhập, sai 5 lần phải chờ đều đúng.

## 4. Thùng rác, chọn nhiều, kéo thả, tìm

1. Ô lọc ở thanh bên: gõ một phần tên, ghi chú, nhãn hoặc đúng ID: danh sách lọc theo (từ 0.47.0 thanh bên chỉ có tài khoản đang mở; tìm trong mọi tài khoản ở Quản lý tài khoản).
2. Ctrl+bấm vài tài khoản, Shift+bấm một dải, Ctrl+A chọn hết: thanh "Đã chọn N · Xóa". Xóa: tài khoản vào Thùng rác.
3. Nút Thùng rác (chân thanh bên): chọn vài mục → Khôi phục; chọn mục khác → Xóa vĩnh viễn (xóa cả đăng nhập trang web của tài khoản đó).
4. Kéo thả tài khoản trong một loại, kéo thả các loại: thứ tự giữ sau khi tắt mở app.
5. Ctrl+K: tìm tài khoản, lệnh (Thùng rác, Tải về, Cài đặt…).

- [ ] Lọc, chọn nhiều, Thùng rác, kéo thả, Ctrl+K đều đúng.

## 5. Ngủ tab, đóng tab, luôn chạy

1. Cài đặt → **Tab và RAM**: để mặc định (ngủ sau 20 phút, đóng sau 60, trần RAM 50%, luân phiên 5 phút). Muốn thử nhanh thì đặt ngủ 1, đóng 2.
2. Mở 3–4 tab, để yên một tab nền: sau thời gian ngủ tab mờ đi với chữ "ngủ"; bấm vào chạy lại ngay, không tải lại trang. Sau thời gian đóng: chữ "đã đóng", tab vẫn ở danh sách; bấm vào thì tải lại trang và vẫn đăng nhập.
3. Sửa một tài khoản → "Luôn chạy để nhận tin nhắn": tab có icon ghim, không bao giờ ngủ hay đóng. Khóa rồi mở app: tài khoản luôn chạy tự mở ở nền.
4. Đặt lại thời gian mặc định sau khi thử.

- [ ] Ngủ, đóng, bấm vào chạy lại, luôn chạy đều đúng với Facebook đã đăng nhập.

## 6. Đo RAM với 10/20/40 tài khoản luôn chạy

Đây là số đo để chỉnh mặc định trần RAM và luân phiên.
1. Ghim "Luôn chạy" cho 10 tài khoản Facebook đã đăng nhập. Chờ 5 phút. Cài đặt → **Đo RAM** → Xuất CSV.
2. Lặp lại với 20 và 40 tài khoản (nếu có đủ).
3. Máy 8 GB (nếu có): xem chế độ luân phiên tự bật ("chờ lượt" ở tab), app không treo, tin nhắn đến chậm vài phút.

- [ ] Gửi 3 file CSV (10/20/40) và cho biết RAM máy.
- [ ] Máy 8 GB không treo (nếu thử được).

## 7. Tải file

1. Trong tab Facebook hoặc muse.ai, tải một ảnh/video/file: không hiện hộp chọn nơi lưu. File nằm ở `Downloads\Tabby`, tên `ID_tênfile` (ID là số của tài khoản).
2. Tải lại đúng file đó: tên thêm ` (1)`.
3. Nút **Tải về** (mũi tên ở chân thanh bên, có số khi đang tải): thấy một danh sách chung cho mọi tab. Thử Tạm dừng, Tiếp tục, Hủy với file lớn; Mở file; nút thư mục mở Explorer chọn đúng file.
4. Tải một file `.exe` hoặc `.msi` bất kỳ (ví dụ bản cài Tabby từ GitHub trong tab): dòng có nhãn "File chạy được", bấm Mở file thì app hỏi lại trước.

- [ ] Tải, tên file, danh sách chung, mở file, mở thư mục, cảnh báo file chạy được đều đúng.

## 8. MCP (nếu anh dùng Claude với app)

1. Cài đặt → **MCP cho AI**: bật, nối Claude như hướng dẫn trên màn.
2. Khóa app: Claude gọi lệnh bị báo "đang khóa". Mở khóa: chạy lại được.
3. Nhật ký ghi "Chỉ giữ 90 ngày gần nhất".

- [ ] MCP bị chặn khi khóa, nhật ký hiện câu giữ 90 ngày.

## 9. Dùng thật 1 tuần

Dùng app hằng ngày như trình duyệt cho các tài khoản thật. Cuối tuần:
- [ ] Không tài khoản nào bị đăng xuất ngoài ý muốn (trừ khi chính trang web bắt đăng nhập lại).
- [ ] Không mất tài khoản, mật khẩu, ghi chú, nhãn, thứ tự.
- [ ] App không treo, không thoát đột ngột. Nếu có: gửi thời điểm và việc đang làm.
