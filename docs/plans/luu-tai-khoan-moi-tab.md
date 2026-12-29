# Lưu tài khoản ở mọi tab

Chủ dự án bàn từng ô của flow rồi chốt "ok flow" ngày 2026-12-29. Flow là nguồn đúng nhất: `docs/design/luu-tai-khoan/flow.drawio` (ảnh `flow.png`). Số trong ngoặc dưới đây là số ô của flow; sơ đồ cố ý không có 20 đến 22.

**Trạng thái: chờ chủ dự án duyệt ảnh mẫu và cho bắt đầu. Chưa viết code.**

## Nguyên tắc

- A. Xong việc, người dùng vẫn ở trang đang xem, đúng địa chỉ đó.
- B. Không ảnh hưởng tới tab nào khác. Ngoại lệ đã báo chủ dự án: vượt trần RAM thì trình duyệt chạy nền lâu không dùng có thể tạm đóng, như khi mở thêm tài khoản bất kỳ.

## Khác bản 0.68.0

| Ô | Trước | Sau |
|---|---|---|
| 1, 2, 3 | Nút Lưu chỉ ở trình duyệt "Trống" | Ở mọi tab, trừ tab đang dùng chính tài khoản của trình duyệt |
| 4, 5 | Trang đăng nhập Google bị nhận là Gmail | Không hiện nút ở `accounts.google.com` |
| 6, 8, 9 | Nút ghi "Lưu tài khoản"; nhiều loại cùng trang thì app tự chọn | Nút ghi tên loại kèm icon; nhiều loại thì hỏi. Cửa sổ ≤ 1000 px bỏ tên loại |
| 10, 11, 12 | Không kiểm tra đăng nhập | 7 loại có sẵn: chưa đăng nhập thì báo, không lưu. Trang lạ có vẻ chưa: hỏi. Không có dấu hiệu: lưu |
| 13, 14 | Luôn tạo tài khoản mới | Trùng cookie nhận dạng: hỏi cập nhật hay lưu mới; tài khoản cũ đang mở nơi khác thì chỉ có lưu mới |
| 15 đến 19 | Không có | Trùng loại với tài khoản của trình duyệt, hoặc còn tab khác cùng loại: lưu, mở ở trình duyệt riêng mới đúng địa chỉ, chuyển sang đó, đóng tab cũ (tab chính thì về trang chủ). Không chắc cookie là đủ thì cảnh báo trước, Hủy thì chưa lưu gì |
| 24 | Ghi "Đã lưu #18", ô tài khoản vẫn "Trống" | Ô tài khoản đổi theo tab đang xem, nút Lưu ẩn; nút Đăng nhập là của tài khoản đó |

Xét ô 15, 16 **trước** khi lưu, để cảnh báo hiện ra lúc app chưa làm gì.

Tab cùng loại còn lại sau khi chuyển: không làm gì (chủ dự án chốt). App không mở thử trang mới trước khi đóng tab cũ (chủ dự án bỏ đề xuất này).

## Cách làm

- **Liên kết tab với tài khoản đã lưu** (`SavedLink`) hiện chỉ có ở trình duyệt "Trống". Mở rộng cho trình duyệt của tài khoản, lưu ở settings, chép cookie liên tục như cũ, chép lần cuối khi đóng.
- **Đổi người trong trình duyệt của tài khoản** (2b, 23a): so SHA-256 của cookie nhận dạng lúc mở với hiện tại. Loại không có cookie nhận dạng thì không nhận ra; hiện chỉ Facebook có.
- **Đã đăng nhập chưa**: Facebook, Gmail, YouTube dùng `signInState` sẵn có; Gemini, ChatGPT, Claude thêm tên cookie sau khi thử trên trang thật; Muse và trang lạ nhìn trang (nút, ô mật khẩu, địa chỉ `/login`). Chỉ xem tên và hạn cookie, không ghi log giá trị.
- **"Chắc cookie là đủ" (17)**: danh sách loại đã thử trên trang thật; loại khác luôn cảnh báo.
- Main tính một lần rồi trả kết quả cho giao diện (loại, đăng nhập, trùng, có phải chuyển không); lúc lưu main kiểm tra lại, không tin giao diện.

## Ảnh hưởng MCP

- `save_browser_account`: nhận mọi trình duyệt; trả lỗi rõ khi chưa đăng nhập; thêm tham số cho "đã có tài khoản" và "phải chuyển trình duyệt" (mặc định dừng và nói lý do, AI gọi lại với lựa chọn).
- Tool liệt kê trình duyệt: mỗi trang có tài khoản đã lưu, kể cả ở trình duyệt của tài khoản. Tài khoản AI không được thấy thì không lộ ID.
- `MCP_INSTRUCTIONS` và `docs/huong-dan-*-ai.md` sửa theo. Không tool nào trả cookie.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kiểu, IPC, preload, test viết trước; `tabs.ts`, `cookies.ts`, `sign-ins.ts`, `mcp/*`; file lớn (`index.ts`, `App.tsx`, `styles.css`, `i18n`); e2e, ảnh, tài liệu, phát hành |
| DeepSeek | Task 1: liên kết tab với tài khoản. Task 2: quyết định bước lưu. Task 3: nút Lưu và các hộp hỏi |

Chữ ký hàm, props và test được viết trước khi chạy từng task; ba mục dưới chốt chi tiết ở bước đó.

## Task 1: Liên kết tab với tài khoản đã lưu

Sửa `src/main/blank-browsers.ts`. Đọc `src/shared/type-match.ts`. Test `src/main/blank-browsers.test.ts`. Cho trình duyệt của tài khoản (id dương) có `links` như trình duyệt "Trống"; dữ liệu bản cũ vẫn đọc được.

## Task 2: Quyết định bước lưu

Tạo `src/main/save-plan.ts`: hàm thuần, vào là trạng thái trình duyệt, trang, loại, đăng nhập, tài khoản trùng; ra là ẩn nút, hỏi loại, chưa đăng nhập, hỏi, đã có, cảnh báo chuyển, chuyển, hoặc lưu tại chỗ. Test `src/main/save-plan.test.ts` đi qua mọi nhánh của flow.

## Task 3: Nút Lưu và các hộp hỏi

Sửa `src/renderer/src/components/SaveAccount.tsx`, `src/renderer/src/components/SaveTypeDialog.tsx`. Đọc `.claude/skills/tabby-ui/SKILL.md`, `Dialog.tsx`, `IconSelect.tsx`. Test hai file `.test.tsx` cùng tên. Các hộp 8, 11, 12, 14, 18 dùng `Dialog`, theo ảnh mẫu.

## Kiểm tra

E2E trên app thật với trang giả nhiều tên miền: đi hết các nhánh của flow, và ở mỗi nhánh so địa chỉ đang xem (A) và danh sách, địa chỉ, cookie của mọi tab khác (B) trước và sau. Ảnh trước và sau ở 1280 và 900, ba theme, tiếng Việt và tiếng Anh.
