# Trình duyệt riêng: thanh bên mới, ô chọn tài khoản, lưu tài khoản từ tab

> Từ 0.49.0 thanh bên không còn dòng loại và nhóm theo loại (mục 2 và 3.7): xem `thanh-ben-danh-sach.md`.

Chủ dự án bàn và chốt ngày 2026-12-23, "Làm đi". Làm trong 2 đợt, mỗi đợt một PR và một bản minor (dự kiến 0.47.0 và 0.48.0; chưa lên 1.0.0).

- **Đợt 1**: mục 2, 3, 5 (nút + vẫn mở hộp Thêm tài khoản như cũ).
- **Đợt 2**: mục 2.5 và 4.

## 1. Tên gọi

- **Trình duyệt riêng**: khung bên phải khi mở một tài khoản. Có nhiều tab dùng chung cookie, tách hẳn với trình duyệt khác (như một profile Chrome). Cách ly như vậy đã có từ trước, đây chỉ là đặt tên. Không dùng chữ "private browser" vì dễ hiểu thành chế độ ẩn danh.
- **Tab chính**: tab trang chủ, không đóng được. **Tab phụ**: các tab còn lại.

## 2. Thanh bên

- 2.1. Hiện mọi loại tài khoản. Dưới mỗi loại chỉ có trình duyệt đang mở, kể cả chạy nền. Tài khoản chưa mở chỉ nằm ở màn Quản lý tài khoản; mở ở đó (hoặc Ctrl+K) thì mới có trình duyệt riêng.
- 2.2. Mỗi dòng: số thứ tự (mờ, đầu dòng), ID, tên.
- 2.3. Số đếm chung cả thanh bên, giữ nguyên tới khi đóng; cái mở sau lấy **số trống nhỏ nhất**; trong loại xếp theo số. Chỉ dùng cho phiên chạy app.
- 2.4. Bấm tên loại hay mũi tên: thu gọn / mở rộng.
- 2.5. (Đợt 2) Nút + cạnh loại: mở trình duyệt mới chưa có ID, vào trang chủ của loại. Ở thanh bên dòng này ghi **"Trống"** (tiếng Anh: "Empty") sau số thứ tự.
- 2.6. Tài khoản đang ngủ, hoặc bị app đóng để trả RAM, vẫn hiện với chấm mờ. Người dùng tự đóng thì mới mất.
- 2.7. Giữ ô lọc (lọc trong các trình duyệt đang mở). Bỏ kéo thả tài khoản, vẫn kéo thả loại. "Chọn tất cả kết quả" ở Ctrl+K chọn ở Quản lý tài khoản.
- 2.8. Tiêu đề "Tất cả tài khoản" đổi thành "Loại tài khoản".
- Số cạnh tên loại vẫn là tổng số tài khoản của loại.

## 3. Ô chọn tài khoản

- 3.1. Có ở mọi tab, giữa nút tải lại và thanh địa chỉ. Bỏ `#ID` ở thanh địa chỉ (thay quyết định 2026-12-21).
- 3.2. Hiện tài khoản của mọi loại, xếp theo nhóm loại, có ô tìm. Tên dài thì cắt tên, luôn thấy đủ ID.
- 3.3. Chọn ở tab nào cũng đổi cả trình duyệt: tab phụ đóng lại, tab chính về trang chủ của loại.
- 3.4. Đổi **cả kho dữ liệu** (partition `persist:<id>`), không xóa rồi nhập cookie: tài khoản cũ không mất đăng nhập. Proxy đi theo tài khoản mới.
- 3.5. Có tab phụ đang mở thì hỏi trước: "3 tab phụ sẽ bị đóng lại." (chỉ một ý này), ô "Không nhắc lại lần sau", bật lại ở Cài đặt › Chung. Không có tab phụ thì đổi luôn.
- 3.6. Tài khoản đang mở ở trình duyệt khác thì chuyển sang trình duyệt đó, không mở trùng.
- 3.7. Chọn tài khoản khác loại thì dòng ở thanh bên chuyển sang nhóm loại đó, giữ nguyên số.

## 4. Lưu tài khoản (trình duyệt chưa có ID, đợt 2)

- 4.1. Tab nào cũng có nút "Lưu tài khoản" riêng, lưu trang ở tab đó thành tài khoản mới. App nhận loại theo địa chỉ, không nhận ra thì hỏi.
- 4.2. Lưu xong, trình duyệt vẫn không thuộc tài khoản nào. Chỉ có ID khi chọn tài khoản ở ô chọn.
- 4.3. Tài khoản vừa lưu nhận cookie mới liên tục tới khi trình duyệt đó đóng, **chỉ cookie thuộc trang của loại đó**. Mở tài khoản đó thì app nhảy tới đúng tab. Thấy đổi người (cookie nhận dạng của loại đổi giá trị) thì ngừng cập nhật và nút trở lại "Lưu tài khoản"; loại không có cookie nhận dạng thì không nhận ra được.
- 4.4. Lưu rồi thì nút thành "Đã lưu #17".
- 4.5. Đóng hoặc đổi tài khoản khi còn tab chưa lưu thì hỏi trước, ghi rõ tab nào.
- 4.6. Tắt app mà chưa lưu thì lần sau mở lại vẫn còn.
- 4.7. Chưa gắn proxy nên dùng IP thật của máy. Từ 2026-12-24 chọn được proxy cho trình duyệt "Trống" (`proxy-moi-trinh-duyet.md`).

## 5. Cookie

- 5.1. Cookie xuống ổ đĩa vài giây sau mỗi lần đổi, không chỉ lúc đóng tab.
- 5.2. Cột Cookie ở Quản lý tài khoản tự cập nhật số khi cookie đổi.
