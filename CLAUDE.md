# CLAUDE.md — hướng dẫn tiếp tục dự án tabby

Đọc file này trước khi làm bất cứ việc gì trong repo.

## Bắt buộc: DeepSeek viết code, Claude không tự làm hết
Chủ dự án chốt lại 2026-12-22, sau khi các đợt từ 2026-12-21 bỏ qua quy tắc này. Áp dụng cho **mọi phiên có viết code**, trên cloud hay trên máy chủ dự án.

**Đang tạm dừng từ 2026-12-30** (chủ dự án: "tạm thời không dùng deepseek"): giao việc cho subagent dùng model rẻ hơn (Sonnet, Haiku), cách chia ở `docs/plans/refactor.md` mục 5; commit có code ghi `DeepSeek: skip owner: "tạm thời không dùng deepseek" (2026-12-30)`. File chỉ Claude được sửa vẫn do phiên chính làm.

1. **Trước khi viết code**: đọc `docs/chien-luoc-ai.md`. Kế hoạch `docs/plans/<đợt>.md` phải có bảng chia việc Claude / DeepSeek và các mục `## Task N` cho DeepSeek (file sửa, file đọc, file test). Claude viết kế hoạch, kiểu, test và file chỉ Claude được sửa.
2. **DeepSeek viết phần còn lại** bằng `node scripts/ds-task.mjs` (cách chạy: `docs/chien-luoc-ai.md` mục 5 và 5a). Cloud không gọi được `api.deepseek.com` thì chạy qua Remote Control ở `D:\dev\tabby`. Cả hai đều không được thì **dừng phần code đó và báo chủ dự án**, không tự viết thay.
3. **Mỗi commit có code ghi một dòng `DeepSeek:`** ở cuối thân commit (`ds-task.mjs` in sẵn):
   - `DeepSeek: docs/plans/<đợt>.md task <N>, <số> tokens`
   - hoặc `DeepSeek: skip <mã>: <chi tiết>`, mã là `small` (tối đa 30 dòng thêm), `big-file` (mọi file code đều trên 25 KB), `failed` (DeepSeek đã chạy mà hỏng), `no-balance` (hết số dư), `owner` (chép lời chủ dự án cho phép).
4. Hook `commit-msg` và CI (`npm run deepseek:check`) chặn commit thiếu dòng này. Không dùng `--no-verify`, không ghi dòng sai sự thật để qua chốt.
5. **Đọc lại trước khi làm**: `git log -15 --format='%h %s%n   %(trailers:key=DeepSeek,separator=; )'` cho biết các đợt trước DeepSeek viết gì, tốn bao nhiêu, vì sao bỏ qua.
6. Báo cáo cuối đợt ghi rõ DeepSeek viết phần nào và số token.

## Bắt buộc: luôn cập nhật MCP khi đổi code
Chủ dự án chốt 2026-12-24: "luôn update MCP khi thay đổi code". Áp dụng cho **mọi PR có code**.

1. **Lúc lập kế hoạch**: `docs/plans/<đợt>.md` có mục `## Ảnh hưởng MCP`, ghi tool nào phải thêm, sửa hoặc bỏ. Không có tool nào thì ghi rõ vì sao (vd chỉ đổi màu).
2. **Cập nhật ngay trong PR đó**, không để sang đợt sau: tool, mô tả tool, `MCP_INSTRUCTIONS` (`src/main/mcp/server.ts`), test và tài liệu `docs/huong-dan-*-ai.md` nếu có nhắc tới. Tính năng mới mà AI dùng được thì có tool đi kèm.
3. **Giữ giới hạn an toàn** (sửa 2026-12-24, AI có toàn quyền trừ các mục này): không tool nào trả mật khẩu, 2FA, cookie, tên đăng nhập, mã truy cập (chỉ ghi được); AI chỉ thấy loại và tài khoản được bật (bật sẵn); việc không hoàn tác được phải hỏi trên app, chuyển vào Thùng rác thì không; mọi lần gọi có nhật ký. Tính năng chạm vào các thứ này thì không đưa vào MCP, trừ khi chủ dự án cho phép.
4. **Mô tả PR** có mục `## MCP`; báo cáo cuối đợt nói MCP đã đổi gì.

## Bắt buộc: ghi vào repo, không ghi vào bộ nhớ dự án
Chủ dự án chốt 2026-12-22: **không lưu gì vào bộ nhớ (memory) của Claude**. Điều cần nhớ thì commit vào repo, qua PR vào `main`: quy tắc và bài học vào `docs/quy-tac-lam-viec.md`, quyết định vào `docs/quyet-dinh.md`, việc chờ vào `docs/to-do.md`, trạng thái vào mục dưới, mỗi đợt xong thêm một dòng vào `docs/lich-su.md`. Repo là **công khai**: không ghi khóa, email, dữ liệu cá nhân hay lời riêng tư.

## Dự án là gì
App desktop **Windows 11** để đăng nhập và dùng song song nhiều tài khoản web (mỗi loại < 100 tài khoản, tổng < 1000; 20–40 tài khoản chạy cùng lúc để nhận tin nhắn). Ví dụ: 10 tài khoản Facebook và 100 tài khoản muse.ai cùng mở mà không xung đột.

## Trạng thái hiện tại
Cập nhật 2027-01-02. Nhật ký từng đợt ở `docs/lich-su.md`: xong đợt nào thêm một dòng ở đó, mục này chỉ sửa cho đúng, không dài thêm.
- **Giai đoạn 1 và 2 xong phần code** (`docs/giai-doan-2.md`), sau đó làm thêm nhiều tính năng theo yêu cầu. Chủ dự án đang dùng thật và gửi góp ý.
- **Bản phát hành gần nhất: 0.82.0** (Tải video hai cột, chọn trong playlist, bảng Tải về).
- **Refactor xong cả 6 đợt** (`docs/plans/refactor.md`). Đã thử trên Windows 2026-12-30 và phát hành.
- **Tiện ích Tải video** (`docs/plans/tien-ich-tai-video.md`): đợt 1 xong, đã thử trên Windows. Đợt 2 (`docs/plans/tai-video-dot-2.md`: cookie theo trang, danh sách trang hỗ trợ) xong ở 0.81.0, chưa thử với tài khoản thật. Đợt 3 (`docs/plans/tai-video-dot-3.md`) xong ở 0.82.0.
- **DeepSeek đang tạm dừng** (mục đầu file).
- **Hoãn**: lưới 4–9 ô, thông báo Windows và số tin chưa đọc của trang web. **Chưa làm**: đồng bộ Google Drive.
- Việc chờ làm, chờ chủ dự án thử hoặc trả lời: `docs/to-do.md`.

## Lệnh kiểm tra chuẩn
`npm run lint && npm run typecheck && npm test && npm run build` — phải xanh trước mỗi commit và trước khi báo xong. Trước khi mở PR chạy thêm `npm run deepseek:check`. CI còn chạy app thật bằng `npm run e2e` (chỉ trên Linux, khoảng 2 phút, `scripts/e2e/run.mjs`).

## File chỉ Claude được sửa
DeepSeek hay agent khác **không được sửa** các file này; cần thay đổi thì ghi vào báo cáo để Claude làm:
`src/shared/*`, `src/main/app-url.ts`, `src/main/app-window.ts`, `src/main/window-options.ts`, `src/preload/*`, `src/renderer/src/env.d.ts`, `src/main/partitions.ts`, `src/main/tab-security.ts` (popup, điều hướng), `src/main/page-events.ts` (khóa trang, áp proxy trước khi tải), `src/main/page-menu-setup.ts` (mở cửa sổ trong phiên, đóng khi khóa), `src/main/ipc.ts` và `src/main/ipc/*` (kiểm tra người gửi, khóa app, đầu vào), `src/main/mcp/*` (mọi tool, lọc quyền, token, hỏi duyệt, nhật ký, dừng AI), `src/main/vault.ts`, `src/main/lock-snapshot.ts`, `src/main/page-mirror.ts`, `src/main/lock-overlay.ts`, `src/main/type-icons.ts`, `src/main/type-icons-setup.ts`, `src/main/secrets.ts`, `src/main/security.ts`, `src/main/clipboard.ts`, `src/main/totp.ts`, `src/main/cookies.ts`, `src/main/google-signin.ts`, `src/main/page-control.ts`, `src/main/debugger-lease.ts`, `src/main/proxies.ts`, `src/main/proxy-store.ts`, `src/main/proxy-service.ts`, `src/main/proxy-check.ts`, `src/main/proxy-error-page.ts`, `src/main/muse-reader.ts`, `src/main/sign-ins.ts`, `src/main/save-sign-in.ts`, `src/main/alerts.ts`, `src/main/alerts-setup.ts`, `src/main/browser-lookup.ts`, `src/main/cookies-controller.ts`, `src/main/muse-setup.ts`, `src/main/account-files.ts`, `src/main/account-import.ts`, `src/main/account-export.ts`, `src/main/metrics.ts`, `src/main/address-controller.ts`, `src/main/app-shell.ts`, `src/main/blank-setup.ts`, `src/main/browser-sessions.ts`, `src/main/lock-setup.ts`, `src/main/mcp-setup.ts`, `src/main/partition-cleanup.ts`, `src/main/proxy-setup.ts`, `src/main/save-account-setup.ts`, `src/main/security-setup.ts`, `src/main/tabs-setup.ts`, `src/main/video-cookies.ts`, `src/main/video-guard.ts`, `src/main/video-kit.ts`, `src/main/video-programs.ts`, `src/main/video-run.ts`, `src/main/videos-setup.ts`, `native/tabby-mcp.cs`.

## Đọc gì
0. `docs/quy-tac-lam-viec.md` — quy tắc chủ dự án đã dặn và bài học kỹ thuật. Đọc đầu mỗi phiên.
0b. `docs/so-do-module.md` — sơ đồ module: code nào nằm đâu, muốn làm gì thì sửa ở đâu. Đọc trước khi sửa code.
1. `docs/quyet-dinh.md` — quyết định đã chốt. Đây là nguồn đúng nhất; nếu khác với ke-hoach.md thì theo file này.
2. `docs/ke-hoach.md` — kế hoạch chi tiết.
3. `docs/yeu-cau-goc.md` — lời của chủ dự án.
4. `docs/giai-doan-2.md` — kế hoạch giai đoạn 2 (đang làm). `docs/giai-doan-1.md` — kế hoạch chi tiết giai đoạn 1 (bản mẫu): tiêu chí hoàn thành, phạm vi, dữ liệu, việc theo ngày, cách đo RAM. Hướng dẫn chủ dự án thử: `docs/huong-dan-thu-gd1.md`, `docs/huong-dan-thu-gd2.md`; kết quả rà soát cuối: `docs/ra-soat-gd1.md`, `docs/ra-soat-gd2.md`.
5. `docs/chien-luoc-ai.md` — chia việc Claude / DeepSeek, Superpowers, code-graph; danh sách file chỉ Claude được sửa (đang áp dụng).
6. `docs/quy-dinh-git.md` — quy định nhánh, commit, PR. Bắt buộc theo.
7. `docs/to-do.md` — việc chờ làm theo ưu tiên (đọc trước khi chọn việc tiếp theo). `docs/lich-su.md` — nhật ký các đợt đã làm, chỉ đọc khi cần tra.
8. `.claude/skills/tabby-ui/SKILL.md` và `DESIGN.md` — skill giao diện và design system "Navy" (ba theme): đọc trước khi sửa `src/renderer/` (token, mẫu component, chữ, trợ năng, tự chụp ảnh kiểm tra).
9. `docs/conventions/release-conventions.md` — version, changelog, release note, phát hành. Bắt buộc theo; prompt ChatGPT cho mục `## User` của fragment ở `docs/prompts/fragment-user-chatgpt.md`.

## Tóm tắt kỹ thuật đã chốt
- **Electron** (React + Node.js), đóng gói `.exe` và `.msi` bằng electron-builder, tự cập nhật. Thư viện chạy lúc runtime khai báo ở `devDependencies` (được gói vào `out/`), không thêm vào `dependencies`.
- Mỗi tài khoản = một `WebContentsView` với partition riêng `persist:<accountId>`; popup/OAuth ép mở trong cùng partition.
- SQLite (`node:sqlite` có sẵn trong Electron) cho dữ liệu quản lý; mật khẩu/2FA mã hóa AES-256-GCM, khóa từ mã PIN 6 số bằng Argon2id.
- Tab ngủ sau X phút (mặc định 20, tối đa 3 tháng), đóng sau Y phút (mặc định 60, luôn > X) hoặc khi vượt trần RAM; chế độ luân phiên trên máy 8 GB.
- Đồng bộ qua **shared folder Google Drive** (dán link + đăng nhập Google một lần, scope `drive.file`, không cần Drive for desktop), mã hóa trước khi rời máy; mỗi tài khoản chỉ mở trên một máy tại một thời điểm.
- Thùng rác có khôi phục; chọn nhiều để xóa/khôi phục hàng loạt.
- Có thể không dùng mã PIN (mặc định khi cài mới, quyết định 2026-12-21): khóa dữ liệu do Windows giữ (`safeStorage`/DPAPI), app mở thẳng, không khóa. Khi dùng PIN: mật khẩu duy nhất là mã PIN 6 số (không có mật khẩu chính), mọi chỗ nhập/đổi PIN dùng chung một hộp thoại 6 ô số, không có nút Hủy; khi app đang khóa có thể mở bằng 3 tên đăng nhập đã lưu (có thể tắt); sai 5 lần → chờ, thời gian chờ tăng dần.
- Giao diện tiếng Việt + tiếng Anh (i18next).
- MCP server trên 127.0.0.1 (token) cho Claude/AI agent, bật sẵn (từ 0.37.0, máy đã tự tắt thì giữ tắt): làm được gần như mọi việc trong app và thao tác trên trang; mọi loại bật sẵn, tắt được theo loại/tài khoản; không đọc được cookie, tên đăng nhập, mật khẩu; việc không hoàn tác được phải duyệt; có nhật ký (`docs/huong-dan-ghi-chu-ai.md`, `docs/huong-dan-muse-ai.md`).

## Ngoài phạm vi (cố ý)
Giả mạo dấu vân tay trình duyệt, xoay IP (proxy cố định từng tài khoản thì được, 0.34.0), bot tự động hóa để lách phát hiện của nền tảng. Ngoại lệ duy nhất: trang đăng nhập Google xưng là Firefox để Google cho đăng nhập (`src/main/google-signin.ts`, quyết định 2026-12-21, U2 thay U1).

## Quy ước làm việc
- Trao đổi với chủ dự án bằng **tiếng Việt**.
- **Trước khi bắt đầu mỗi đợt (khoảng 1 ngày việc)**: báo chủ dự án ngắn gọn sẽ làm gì, chờ chủ dự án xác nhận rồi mới làm. Trong đợt thì tự làm, không bắt chủ dự án thao tác.
- Ghi mọi quyết định mới vào `docs/quyet-dinh.md` (kèm ngày) và cập nhật `docs/ke-hoach.md` cho khớp, rồi commit.
- Thư mục làm việc trên máy chủ dự án: `D:\dev\tabby`.
- **Mọi tài liệu phải nằm trong repo này** (đồng bộ với `D:\dev\tabby`), để chủ dự án tiếp tục được bằng bất kỳ tài khoản Claude nào. Không để tài liệu chỉ ở nơi khác.
- Git theo `docs/quy-dinh-git.md`.

## Phát hành (bắt buộc cho mọi PR)
- Mọi PR theo `docs/conventions/release-conventions.md`: thêm fragment `changes/<nhánh>.md`, chạy `npm run release`, commit `chore(release): <version>`.
- Không sửa tay `version`, `CHANGELOG.md`, `RELEASE_NOTES.md`.
- Sau commit release **không thêm commit nào**, trừ khi `git revert` commit release rồi chạy lại release.
- Merge PR bằng **merge commit** (không squash, không rebase).
- Không bao giờ commit `.env` hay khóa API (`DEEPSEEK_API_KEY` nằm trong `D:\dev\tabby\.env`, đã có trong `.gitignore`).
