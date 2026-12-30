# Menu chuột phải trong trang web

Chủ dự án yêu cầu 2026-12-30: "thêm tính năng khi ấn chuột phải ở trong trang web của tab. Làm hết giống theo chrome hiện tại", rồi chọn **1C 2A 3A**, "làm đi". Ba đợt, mỗi đợt một PR, bản minor.

## Bản chốt

- **1C**: menu theo chỗ bấm như Chrome, thêm mã QR, Google Lens, chế độ đọc, Hỏi Gemini, dịch cả trang.
- **2A**: "Lưu" thì lưu thẳng vào `Downloads\Tabby`, không hỏi nơi lưu, có trong danh sách tải.
- **3A**: dịch trang bằng bộ dịch của Firefox (Bergamot) chạy trên máy, nội dung trang không rời máy.
- Không làm: Cast, Gửi tới thiết bị (dịch vụ riêng của Chrome); Adobe Acrobat, IDM, GPT Workspace (tiện ích, Electron không hỗ trợ).

| Đợt | Nội dung |
|---|---|
| 1 | Menu cơ bản, Ctrl+S, Ctrl+P, Ctrl+U |
| 2 | Mã QR, Google Lens, chế độ đọc, Hỏi Gemini |
| 3 | Dịch trang: làm bản thử, chủ dự án xem chất lượng, tốc độ, RAM rồi mới đưa vào app |

## Đợt 1

Thứ tự nhóm trong menu; nhóm trống thì bỏ, "Kiểm tra" luôn ở cuối:

1. **Link**: Mở link trong tab mới (tab nền, cùng tài khoản), Lưu link, Chép địa chỉ link. Link `mailto:`, `tel:`… chỉ có Chép.
2. **Ảnh, video, âm thanh**: Mở trong tab mới (chỉ http/https), Lưu, Chép ảnh, Chép địa chỉ.
3. **Ô nhập**: Hoàn tác, Làm lại; Cắt, Chép, Dán, Dán không định dạng, Chọn tất cả.
4. **Chữ đang chọn**: Chép, Tìm trên Google, Dịch bằng Google Dịch (mở tab mới). Ô mật khẩu không có tìm và dịch.
5. **Trang** (chỉ khi không rơi vào 1–4): Quay lại, Tiến tới, Tải lại; Lưu trang, In; Xem mã nguồn.
6. **Kiểm tra** (Inspect): DevTools ở cửa sổ riêng.

- Menu chuẩn của Windows (`Menu.popup`): trang web luôn đè lên HTML của khung app nên menu HTML sẽ bị che.
- Trang tự có menu riêng (Google Docs) thì giữ menu của trang, như Chrome.
- Lưu trang ra một file `.mhtml` (gồm cả ảnh), không ra HTML kèm thư mục, để danh sách tải chỉ có một dòng.
- Xem mã nguồn mở ở cửa sổ riêng, cùng phiên: tab của Tabby chỉ nhận http/https.
- Ctrl+S, Ctrl+P, Ctrl+U đi qua menu ẩn như Ctrl+F: trang có phím riêng (Google Docs) được dùng trước.
- **Khóa app**: đóng menu, DevTools và cửa sổ mã nguồn, vì chúng nằm ngoài lớp khóa và cho xem cookie, nội dung trang.

## Ảnh hưởng MCP

Không thêm tool ở đợt 1. AI đã có tool mở, quay lại, tải lại, đọc trang. "Lưu trang" không đưa vào MCP: file lưu ra không qua bộ lọc tên đăng nhập (`hide-usernames.ts`), nên AI đọc file sẽ thấy điều Tabby đang giấu. In, DevTools, mã nguồn chỉ dành cho người dùng.

## Chia việc

| Ai | Việc |
|---|---|
| Phiên chính | Kế hoạch, test, `page-menu-setup.ts` (phiên đăng nhập, khóa app), nối vào tab và phím tắt, e2e, tài liệu |
| Sonnet (DeepSeek đang tạm dừng) | Task 1: `src/main/page-menu.ts` |

## Task 1: Nội dung menu

Sửa `src/main/page-menu.ts` (đã có kiểu và khung hàm, giữ nguyên chữ ký). Làm xanh `src/main/page-menu.test.ts`. Không import Electron, không dùng `any`.
