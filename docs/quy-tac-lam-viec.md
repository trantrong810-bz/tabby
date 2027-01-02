# Quy tắc làm việc và bài học

Đọc đầu mỗi phiên. Đây là nơi thay cho bộ nhớ của Claude (chủ dự án chốt 2026-12-22): có quy tắc hay bài học mới thì sửa file này trong PR đang làm. Quyết định về sản phẩm nằm ở `docs/quyet-dinh.md`, không chép lại ở đây.

## 1. Cách làm với chủ dự án

- Trả lời bằng ngôn ngữ chủ dự án đang dùng (thường là tiếng Việt).
- Trước mỗi đợt khoảng một ngày việc: tóm tắt ngắn sẽ làm gì, DeepSeek làm phần nào, đã đọc tài liệu nào, rồi chờ xác nhận. Trong đợt thì tự làm hết, kể cả phát hành và PR, không hỏi thêm.
- Khi đưa lựa chọn: đánh số câu hỏi, đặt mã cho từng phương án bằng chữ cái Latin không dấu (1A, 2B; không dùng Đ), kèm phương án khuyên dùng.
- Chưa rõ thì hỏi. Không tự thay bằng cách khác (vd được nhờ tạo video qua Tabby/Muse thì không tạo bằng đường khác).
- Claude tự làm mọi thao tác (git, lệnh trên máy), không giao cho chủ dự án; chủ dự án chỉ xác nhận.
- Báo tiến độ ngắn gọn, tránh để chờ lâu mà không có tin.
- Giao diện: cho xem ảnh trước khi ghi quyết định và trước khi phát hành. Ảnh kiểm tra luôn là **cặp trước và sau**. **Khoanh đỏ chỗ thay đổi** trong ảnh gửi chủ dự án, đánh số để đối chiếu với lời giải thích (2026-12-23).
- **Tên loại tài khoản ở bất cứ đâu trong app đều có icon loại đứng trước** (2026-12-29), như tên proxy luôn có chấm trạng thái. Cách làm: `.claude/skills/tabby-ui`.
- **Vẽ sơ đồ thì đánh số ở mọi nơi** để tiện trao đổi (2026-12-29): mỗi ô một số (1, 2, 3...), mỗi nhánh rẽ là số của ô cộng chữ cái (2a, 2b). Sơ đồ flow vẽ bằng draw.io, gửi kèm ảnh PNG.
- **Mỗi lần dùng một ứng dụng, đối chiếu phiên bản của nó trước** và cập nhật hướng dẫn theo bản đang chạy rồi mới dùng (chủ dự án, 2027-01-02). Với Tabby: gọi `get_app_info`, tool này trả về phiên bản và hướng dẫn hiện tại; khác bản đã biết thì theo bản mới và lấy lại danh sách tool.
- Rà soát kỹ **trước và sau** mọi thay đổi. Lỗi đã gặp thì thêm kiểm tra tự động để không lặp lại.

## 2. Code, git, PR

- DeepSeek: mục "Bắt buộc" ở đầu `CLAUDE.md` và `docs/chien-luoc-ai.md`. Task DeepSeek hỏng thì xem lại test Claude viết trước, có thể test sai.
- MCP: mọi PR có code phải xét và cập nhật MCP trong chính PR đó, theo mục "luôn cập nhật MCP" ở đầu `CLAUDE.md` (2026-12-24).
- Dùng skill Superpowers khi lập kế hoạch và code (`writing-plans`, `test-driven-development`, `executing-plans`).
- Sửa giao diện: đọc `.claude/skills/tabby-ui` trước (ưu tiên cao nhất), rồi `frontend-design`, `ui-ux-pro-max`, `impeccable`, `web-design-guidelines`. Thứ tự: rà soát, thiết kế, làm, rà soát lại.
- Thêm một hàm IPC (2026-12-30): (1) `src/shared`: khai báo hàm và kênh ở `ipc-contract.ts`, nối tên hàm với kênh ở `ipc-api.ts`; (2) handler ở nhóm hợp với nó trong `src/main/ipc/`; (3) chỗ dùng. Preload và `createMockApi` tự có. Quên bước nào thì typecheck hoặc test đỏ.
- Thêm một tool MCP (2026-12-30): viết ở file vùng hợp với nó, `src/main/mcp/<vùng>-tools.ts`; tool đổi dữ liệu loại hay tài khoản thì đặt `changesData: true` để giao diện tải lại; chạy `npx vitest run src/main/mcp/tool-list.test.ts -u` rồi đọc lại phần đổi trong file `.snap` (đó là đúng những gì AI thấy) và sửa số tool ở test đó.
- Lời dặn AI chọn tool nào phải nằm ở **mô tả tool** dễ bị chọn nhầm, không chỉ ở `MCP_INSTRUCTIONS` (2027-01-02): hướng dẫn chỉ gửi lúc AI kết nối nên app Claude mở sẵn vẫn giữ bản cũ sau khi Tabby cập nhật, còn danh sách tool thì được lấy lại. Claude Code cắt hướng dẫn ở 4.096 ký tự (trước 2.1.296 là 2.048): điều quan trọng để lên đầu.
- Thêm, đổi tên hay tách file thì sửa `docs/so-do-module.md` trong cùng PR. Xong một đợt thì thêm một dòng vào cuối `docs/lich-su.md`, không viết nhật ký vào `CLAUDE.md` (2026-12-30).
- Tên nhánh theo công việc, không theo mã thread (`docs/quy-dinh-git.md`).
- Claude tự mở PR và tự merge (merge commit) khi CI xanh, không cần hỏi, trừ khi chủ dự án dặn chờ. **Merge xong xóa nhánh ngay.**
- commitlint không nhận mô tả bắt đầu bằng chữ hoa (vd "UI-5 ..."), mỗi dòng thân commit tối đa 100 ký tự.
- Thread của channel chạy trên cloud của Claude Duet: mạng chặn `api.deepseek.com` và không có khóa (từ 2026-12-29 đã mở và có khóa, thử gọi trước), thread cũng không tự mở được phiên Remote Control (chỉ channel mở được). Gặp vậy thì đẩy nhánh có kế hoạch + test trước, rồi nhờ channel mở phiên trên máy chủ dự án để chạy `ds-task.mjs` (2026-12-22).
- `ds-task.mjs` chạy `npm run typecheck` cả dự án: test viết trước của task phải có khung component/props (trả `null`) để typecheck xanh, chỉ test đỏ.
- Trước khi chạy DeepSeek: xem số dư, tránh giờ cao điểm, chia task nhỏ; chạm trần 32.000 token mà không có code thì dừng ngay. Số liệu ở `docs/chien-luoc-ai.md` mục 5, "Bài học 0.69.0" (2026-12-29).
- Mục `## User` của fragment do ChatGPT soạn trên Chrome của chủ dự án. Không kết nối được Chrome thì Claude viết theo `docs/prompts/fragment-user-chatgpt.md` và nói rõ trong báo cáo.

## 3. Chạy và kiểm tra app trên cloud

- Cài Electron: `node node_modules/electron/install.js`. Chạy dưới `xvfb-run -a` với `--disable-gpu`, không thì ảnh chụp bị đen.
- Thử toàn màn hình dưới Xvfb cần trình quản lý cửa sổ (`apt-get install openbox`, chạy nó trước app), và chụp cả màn hình bằng `import -window root`.
- E2E trên Linux cần `TABBY_E2E_PLAIN_OS_KEY=1` và `--password-store=basic`; e2e về PIN dùng `TABBY_E2E_FORCE_PIN=1`.
- Thử phím tắt bằng phím thật: `xdotool` + `openbox` dưới Xvfb (mẫu `scripts/e2e/phim-tat-chrome.mjs`). Phím do Playwright gửi không đi qua menu của Electron, nên không thấy lỗi như Ctrl+W tắt cả app (2026-12-25).
- Electron đưa con trỏ vào trang mỗi khi app gọi `loadURL`; muốn giữ con trỏ ở khung app thì phải lấy lại sau sự kiện `focus`, chờ một nhịp (2026-12-25). Trang ở nền thì `src/main/page-focus.ts` tự trả con trỏ (2026-12-30). Trang bị ẩn mất con trỏ: chỉ đưa con trỏ vào trang khi trang đã hiện (`usePageFocus`).
- Trang nhận con trỏ lúc đang ẩn (tạo mới sau hộp thoại) sẽ mất con trỏ khi hình chiếu của nó tắt, khoảng 200 ms sau khi hộp thoại đóng; `PageFocus.focusPage` cho rời ra rồi vào lại (2026-12-30). Kịch bản e2e lúc xanh lúc đỏ thì lặp riêng bước đó vài trăm lần, ghi vết `focus`/`blur`, đừng đoán.
- Mở lại app thì các trình duyệt cũ tải ở nền, cách nhau 1,5 giây: kịch bản e2e đếm số lần tải phải chờ không còn tab `unloaded` (2026-12-30).
- Thử trên máy Windows của chủ dự án (2026-12-30): qua Remote Control, trong worktree riêng, chạy từng `node scripts/e2e/<tên>.mjs` (`npm run e2e` chỉ chạy trên Linux). Tabby thật giữ cổng MCP 47821 nên kịch bản có MCP phải đổi cổng của app thử trước; không chạy kịch bản ghi đè clipboard khi chủ dự án đang dùng máy.
- Bản chạy từ mã nguồn dùng mã app Windows riêng (`appUserModelId`, `src/main/toasts.ts`): Electron tự tạo `Electron.lnk` trong Start Menu theo mã này, trùng mã bản cài thì taskbar hiện icon Electron thay icon Tabby (2026-12-30). Gặp lại: tìm `.lnk` mang mã `vn.trantrong.tabby` mà không trỏ tới `Tabby.exe`.
- `scripts/e2e/ui-audit-full.mjs` đi qua mọi màn ở 1280 và 900, có `LANG_UI=en`; chạy cả trên bản cũ để có ảnh trước. Kịch bản xanh chưa đủ: thử thêm trạng thái khó (nhiều tài khoản, thùng rác, tải về, cookie thật, màn khóa, dán proxy).
- Thử theo tên miền thật khi cloud không vào được trang: `scripts/e2e/fake-sites.mjs` dựng máy chủ HTTPS và trỏ mọi tên miền về đó (2026-12-29). Không tự chạy song song hai e2e có MCP: chúng dùng chung cổng; `npm run e2e` thì được, vì mỗi kịch bản có mạng riêng.
- `npm run build && npm run e2e` chạy bộ e2e của CI trong khoảng 2 phút (2026-12-30). Thêm kịch bản mới thì thêm tên vào `SUITE` ở `scripts/e2e/run.mjs`, sau khi chạy ít nhất 5 lần đều xanh; đổi giao diện mà kịch bản đỏ thì sửa kịch bản trong cùng PR.
- Vitest của renderer không đọc được CSS bằng `?raw`; kiểm tra CSS đặt ở `scripts/checks/`.
- Trang giả trong e2e phải chép đúng thẻ, `role` và các trạng thái (đang tải, trống, ghim sẵn) của trang thật; bản 0.63.0 hỏng vì trang giả dùng `<button>` còn Muse thật dùng `div role=button`. Đọc được một phần thì hiện phần đó và ghi rõ phần thiếu, không bỏ trống cả cột.
- Thử tạo ảnh/video trên Muse thật: không chờ chữ "Assistant is idle"; dò thẳng phần tử ảnh/video và tải về ngay khi có.

## 4. Lịch sử đã chuyển từ bộ nhớ

Phần lớn ghi chú cũ đã có sẵn trong repo, đọc ở:

| Chủ đề | Nơi đọc |
|---|---|
| Phạm vi app, kế hoạch gốc | `docs/yeu-cau-goc.md`, `docs/ke-hoach.md` |
| Phát hành | `docs/conventions/release-conventions.md` |
| Proxy riêng từng tài khoản | `docs/plans/proxy-dot-1.md` |
| Có/không dùng mã PIN | `docs/plans/pin-tuy-chon-dot-1.md` |
| Design system và các đợt UI-1 đến UI-5 | `DESIGN.md`, `docs/plans/ui-ux-ke-hoach.md`, `docs/design/ui-2/`, `docs/design/ui-3/` |
| Rà soát giao diện lần 2 (0.38.0) | `docs/quyet-dinh.md`, dòng 2026-12-21 |
| Sửa giao diện đợt 2, 3 | `docs/ra-soat-ui-dot-2.md`, `docs/ra-soat-sua-giao-dien-dot-3.md` |
| Sửa giao diện đợt 4 và hai bảng quản lý | tài liệu của nhánh `fix/ui-dot-4`, vào `main` cùng PR đó |
| AI điều khiển trang | `docs/plans/muse-dot-1.md`, `docs/plans/ai-dieu-khien-dot-1.md` |

Còn sót đã biết: bảng tài khoản ở bề rộng 1280 vẫn phải cuộn ngang để thấy cột Cookie, RAM và ⋯ (0.40.0).
- **Giả lập qua debugger (CDP) phải thử bằng Electron thật** (2026-12-25): test với đối tượng giả vẫn xanh trong khi script không chạy (thiếu `Page.enable`) và lệnh tới quá trễ khi trang đang chuyển hướng (Chromium giữ lệnh tới lúc trang mới mở xong). Sửa `google-signin.ts` thì chạy `scripts/e2e/dang-nhap-google.mjs`.
