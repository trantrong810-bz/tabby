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

## Đợt 2

| Mục | Hiện khi | Làm gì |
|---|---|---|
| Tạo mã QR cho trang này | chỗ trống của trang | Hộp thoại có mã QR và địa chỉ, nút Chép ảnh, Lưu ảnh. Tạo trên máy bằng `qrcode`. Địa chỉ trên 2.000 ký tự thì mục mờ |
| Mở ở chế độ đọc | chỗ trống của trang | Cửa sổ riêng, chỉ chữ và ảnh. Lấy bài bằng Readability của Firefox |
| Hỏi Gemini về trang này, về đoạn này | chỗ trống, hoặc chữ đang chọn (trừ ô mật khẩu) | Chép địa chỉ trang hoặc chữ đang chọn, mở `gemini.google.com/app` ở tab mới cùng tài khoản, báo dán bằng Ctrl+V |
| Tìm ảnh bằng Google Lens | ảnh | Ảnh ai cũng tải được: mở kết quả ở tab mới. Còn lại: chép ảnh, mở trang tìm bằng ảnh của Google, báo dán bằng Ctrl+V |

- **Lens**: tải thử ảnh không kèm cookie (tối đa 3 giây) để biết Google có xem được không. Ảnh cần đăng nhập, ảnh trong mạng nhà thì không gửi địa chỉ đi. Đã thử 2026-12-30: `lens.google.com/uploadbyurl?url=…` ra kết quả, `google.com/?olud` mở sẵn khung tìm bằng ảnh.
- **Gemini** không tự điền câu hỏi: không có địa chỉ chính thức để điền sẵn, và tự gõ vào trang của tài khoản là tự động hóa.
- **Chế độ đọc**: thư viện chạy ở vùng cách ly của trang (trang không thấy, không sửa được). Cửa sổ đọc cùng phiên để ảnh cần đăng nhập vẫn hiện, tắt JavaScript, CSP chỉ cho ảnh và CSS. Link trong bài mở ở tab của tài khoản. Bài dưới 200 ký tự hoặc quá 1,5 MB thì báo không tìm thấy bài viết.
- **Tin báo** là một hàng dưới thanh địa chỉ như thanh tìm (trang web đè lên HTML nên không nổi trên trang được), tự mất sau 10 giây.
- **Khóa app**: đóng cửa sổ đọc, bỏ mã QR đang giữ.

## Ảnh hưởng MCP

Đợt 2 không thêm tool: AI đã đọc được chữ của trang (`get_tab_text`), mở được Gemini, Google bằng `open_page`; mã QR và cửa sổ đọc là để người dùng nhìn.

Đợt 1 không thêm tool. AI đã có tool mở, quay lại, tải lại, đọc trang. "Lưu trang" không đưa vào MCP: file lưu ra không qua bộ lọc tên đăng nhập (`hide-usernames.ts`), nên AI đọc file sẽ thấy điều Tabby đang giấu. In, DevTools, mã nguồn chỉ dành cho người dùng.

## Chia việc

| Ai | Việc |
|---|---|
| Phiên chính | Kế hoạch, test, `page-menu-setup.ts` (phiên đăng nhập, khóa app), nối vào tab và phím tắt, e2e, tài liệu |
| Sonnet (DeepSeek đang tạm dừng) | Task 1: `src/main/page-menu.ts` |

## Task 1: Nội dung menu

Sửa `src/main/page-menu.ts` (đã có kiểu và khung hàm, giữ nguyên chữ ký). Làm xanh `src/main/page-menu.test.ts`. Không import Electron, không dùng `any`.

## Chia việc đợt 2

| Ai | Việc |
|---|---|
| Phiên chính | Kế hoạch, test, kiểu và IPC, `page-menu-setup.ts`, nối vào `App.tsx`, e2e, tài liệu |
| Sonnet | Task 2: `page-menu.ts`, `page-reader.ts`. Task 3: `QrDialog`, `PageNotice`, `usePageTools`, chữ, CSS |

## Task 2: Mục menu mới và trang đọc

Sửa `src/main/page-menu.ts`, `src/main/page-reader.ts` (đã có kiểu và khung hàm, giữ nguyên chữ ký). Làm xanh `src/main/page-menu.test.ts`, `src/main/page-reader.test.ts`. Không import Electron, không dùng `any`.

## Task 3: Hộp mã QR và hàng tin báo

Sửa `src/renderer/src/components/QrDialog.tsx`, `PageNotice.tsx`, `src/renderer/src/hooks/usePageTools.ts`, `styles/toolbar.css`, `styles/dialogs.css`, `i18n/vi.json`, `i18n/en.json`. Làm xanh `QrDialog.test.tsx`, `PageNotice.test.tsx`, `usePageTools.test.ts`.

## Kết quả bản thử dịch trang (đợt 3, 2026-12-30)

Bergamot WASM (`@browsermt/bergamot-translator` 0.4.9) với model của Firefox, đo trên cloud:

| Mục | Anh sang Việt | Việt sang Anh |
|---|---|---|
| Tải về một lần | 26,9 MB | 15,2 MB |
| Tốc độ | khoảng 220 từ/giây | khoảng 780 từ/giây |

- Phần đang thấy trên màn hình xong sau 1,6 đến 4,1 giây; cả trang 1.039 từ mất 8,2 giây, 2.863 từ mất 29 giây.
- RAM thêm 305 đến 361 MB lúc dịch, tắt bộ dịch thì trả lại gần hết.
- Anh sang Việt khá tốt; yếu ở thành ngữ, tên riêng, nút một chữ, và dịch cả lệnh trong đoạn mã. Việt sang Anh kém hơn.
- Chờ chủ dự án xem rồi quyết định có đưa vào app không.
