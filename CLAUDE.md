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
Chủ dự án chốt 2026-12-22: **không lưu gì vào bộ nhớ (memory) của Claude**. Điều cần nhớ thì commit vào repo, qua PR vào `main`: quy tắc và bài học vào `docs/quy-tac-lam-viec.md`, quyết định vào `docs/quyet-dinh.md`, việc chờ vào `docs/to-do.md`, trạng thái vào mục dưới. Repo là **công khai**: không ghi khóa, email, dữ liệu cá nhân hay lời riêng tư.

## Dự án là gì
App desktop **Windows 11** để đăng nhập và dùng song song nhiều tài khoản web (mỗi loại < 100 tài khoản, tổng < 1000; 20–40 tài khoản chạy cùng lúc để nhận tin nhắn). Ví dụ: 10 tài khoản Facebook và 100 tài khoản muse.ai cùng mở mà không xung đột.

## Trạng thái hiện tại
- 2026-12-18: chủ dự án đã cho bắt đầu **giai đoạn 1**. Đang làm theo các đợt trong `docs/plans/gd1-dot-N.md` (xem bảng đợt ở `docs/chien-luoc-ai.md` mục 3).
- 2026-12-18 (đợt 9): code giai đoạn 1 đã đủ (đợt 1–8, R1–R3; bản 0.4.1 trên GitHub Releases). Chờ chủ dự án thử theo `docs/huong-dan-thu-gd1.md` và gửi số đo RAM.
- 2026-12-18: chủ dự án cho bắt đầu **giai đoạn 2** (`docs/giai-doan-2.md`, đợt trong `docs/plans/gd2-dot-N.md`). Đợt 1: mật khẩu chính và kho mã hóa (0.5.0). Đợt 2: khóa tạm bằng PIN. Làm mới giao diện Than chì (UI-1…UI-5). Đợt 3: thùng rác, chọn nhiều, kéo thả, lọc theo ghi chú/nhãn, danh sách 1000 tài khoản (0.12.0). Đợt 4: ngủ/đóng tab, trần RAM, luôn chạy, luân phiên (0.13.0). Đợt 5 (lưới 4–9 ô) hoãn, xem xét sau (`docs/to-do.md`). Đợt 6: chỉ phần tải file (0.14.0); thông báo Windows, số tin chưa đọc, hỏi quyền hoãn (`docs/to-do.md`). Đợt 7: nhật ký MCP giữ 90 ngày, hướng dẫn thử `docs/huong-dan-thu-gd2.md`, rà soát `docs/ra-soat-gd2.md` (0.14.1). Code giai đoạn 2 xong; chờ chủ dự án thử, gửi số đo RAM, dùng thật 1 tuần.
- 2026-12-21: **proxy riêng từng tài khoản** (0.34.0, `docs/plans/proxy-dot-1.md`): màn Quản lý proxy, cột/bộ lọc Proxy; proxy chết thì chặn tab, không dùng IP thật.
- 2026-12-21: **tùy chọn có/không dùng mã PIN** (0.35.0, `docs/plans/pin-tuy-chon-dot-1.md`): ô "Dùng mã PIN" ở Cài đặt › Bảo mật; cài mới mặc định không dùng PIN (Windows giữ khóa qua `safeStorage`), không có khóa app.
- 2026-12-21: **bật sẵn MCP và AI cho Muse, màn chào lần đầu mở app** (0.37.0).
- 2026-12-21/22: sửa giao diện đợt 1–3 xong (0.38.0–0.40.0).
- 2026-12-22: **sửa giao diện đợt 4** (`docs/plans/sua-giao-dien-dot-4.md`): hai bảng quản lý không còn cột Thao tác và ô chọn; chuột phải mở menu, chọn hàng như file trong Windows, sửa ngay trong ô.
- 2026-12-22: **màn chào hiện mỗi khi không xem tài khoản nào** (`docs/plans/man-chao-man-trong.md`), không chỉ lần đầu mở app.
- 2026-12-23: **lọc Có / Không có (Cookie, Tên đăng nhập, Ghi chú) và ô tìm trong hộp Cookie** (`docs/plans/loc-co-khong-tim-cookie.md`).
- 2026-12-23: **làm lại các hộp Cookie** (`docs/plans/hop-cookie-chon-dong.md`): một hộp dùng chung cho tài khoản và dòng sắp nhập, chọn hàng (cả chỉ bằng bàn phím), bộ lọc, chuột phải, hoàn tác xóa.
- 2026-12-23: **trình duyệt riêng** (`docs/plans/trinh-duyet-rieng.md`), xong cả hai đợt. 0.47.0: thanh bên chỉ hiện trình duyệt đang mở, ô chọn tài khoản cạnh thanh địa chỉ. 0.48.0: nút + mở trình duyệt "Trống" (id âm, `src/main/blank-browsers.ts`), nút Lưu tài khoản ở từng tab. Thêm tài khoản bằng tay chỉ còn ở Quản lý tài khoản.
- 2026-12-23: **trang web toàn màn hình** (`docs/plans/trang-toan-man-hinh.md`): video YouTube và mọi trang khác phủ kín màn hình, Esc để thoát; trang nền không tự chiếm màn hình được.
- 2026-12-23: **thanh bên là danh sách trình duyệt riêng** (0.49.0, `docs/plans/thanh-ben-danh-sach.md`): không còn dòng loại, xếp theo số, icon loại trước ID; loại quản lý ở Quản lý tài khoản › Loại tài khoản.
- 2026-12-24: **nút proxy và cookie ở mọi trình duyệt riêng** (`docs/plans/proxy-moi-trinh-duyet.md`), kể cả "Trống"; "Trống" có icon loại; thanh bên: nền xanh là đang mở, viền xanh là đang chọn, không còn nút trong hàng; Quản lý proxy sửa ngay trong ô.
- 2026-12-24: **"Tên hiển thị" của tài khoản đổi thành "Tên gợi nhớ"** (`docs/plans/ten-goi-nho.md`): code và MCP là `nickname`, cột trong SQLite vẫn là `label`.
- 2026-12-24: **AI toàn quyền qua MCP** (`docs/plans/mcp-toan-quyen.md`), trừ đọc cookie, tên đăng nhập, mật khẩu: 58 tool, mọi loại bật sẵn (migration 18); tool quản lý ở `src/main/mcp/manage-tools.ts`, phạm vi AI thấy ở `src/main/mcp/scope.ts`.
- 2026-12-24: **cột "Cho AI sử dụng (MCP)" ở Quản lý tài khoản** (`docs/plans/cot-mcp.md`), có chữ (i) (`InfoTip`); màn "Tài khoản agent được thấy" là bảng theo loại, không liệt kê tài khoản.
- 2026-12-24: **dấu hiệu AI đang dùng tab và nút Dừng AI** (0.55.0, `docs/plans/dau-hieu-ai.md`): trạng thái và chặn ở `src/main/mcp/activity.ts`, lớp nổi trên trang ở `src/main/ai-overlay.ts`.
- 2026-12-25: **theo dõi tài khoản Muse** (0.56.0, `docs/plans/theo-doi-muse.md`): cột Hạn mức, Video, Tác vụ ở Quản lý tài khoản; đọc ở trang ẩn (`src/main/muse-reader.ts`), 3 tool MCP ở `src/main/mcp/muse-tools.ts` (tổng 61).
- 2026-12-25: **theme Sáng, Tối, Hiện đại** (0.57.0, `docs/plans/theme.md`): chọn ở Cài đặt › Chung, mặc định Hiện đại, thay hẳn "Than chì"; `src/main/theme.ts` giữ theme, màu ở bốn khối token của `styles/tokens.css`; 2 tool MCP (tổng 63).
- 2026-12-25: **phím tắt như Chrome** (`docs/plans/phim-tat-chrome.md`): Ctrl+F (thanh tìm `FindBar`, `src/main/page-find.ts`), Ctrl+T, Ctrl+W, Ctrl+Tab, Ctrl+Shift+T (`src/main/closed-pages.ts`); phím tab trang bắt trước trang, Ctrl+F qua mục menu ẩn để Google Sheets, Docs được dùng trước; tool `reopen_closed_page` (tổng 64).
- 2026-12-25: **hộp Thêm tài khoản mới, nút mắt ở ô mật khẩu, tên gợi nhớ tự điền** (0.59.0, `docs/plans/hop-them-tai-khoan.md`): `PasswordInput` cho mọi ô mật khẩu, `IconSelect` cho mọi ô chọn loại và proxy; tên con vật ở `src/main/animal-names.ts`, tên đã điền ở bảng `used_nicknames` (migration 20), không dùng lại.
- 2026-12-25: **chuông thông báo** (0.60.0, `docs/plans/chuong-thong-bao.md`): `NotificationPanel`, `NotificationsScreen`; bảng `activity` và `accounts.created_at`, `edited_at` (migration 21); `src/main/activity-recorder.ts` ghi ai làm (IPC là người dùng, tool MCP là AI; việc app tự làm không ghi), `src/main/activity-log.ts` lưu; tool `list_activity` (tổng 65).
- 2026-12-25: **cảnh báo "Cần xử lý"** (0.61.0, `docs/plans/canh-bao.md`): proxy lỗi (`src/main/proxy-monitor.ts`), proxy hết hạn (`proxies.expires_on`), tài khoản Facebook, Gmail, YouTube bị đăng xuất (`src/main/sign-ins.ts`), ghép ở `src/main/alerts.ts`, bảng `alerts` và `sign_ins` (migration 22), thông báo Windows; tool `list_alerts` (tổng 66).
- 2026-12-25: **Cài đặt không còn nút Lưu** (0.62.0, `docs/plans/cai-dat-luu-ngay.md`): sửa là lưu luôn, Esc ở ô nhập trả lại giá trị cũ.
- 2026-12-25: **cột Video, Tác vụ của Muse đếm cả việc tự làm** (`docs/plans/muse-dem-video-tac-vu.md`): Activity đọc ở `muse-reader.ts` (`ACTIVITY_SCRIPT`), bảng `muse_activity`, `muse_reads` (migration 23), `peekMuse` ngó trang đang mở để đọc lại sớm.
- 2026-12-25: **Video, Tác vụ của Muse đếm theo khung chat, menu chuột phải chia nhóm** (`docs/plans/muse-dem-theo-chat.md`): thay cách đếm ở dòng trên; hiểu tin ở `src/main/muse-chats.ts`, đọc trang ở `muse-reader.ts`, lịch đọc ở `muse-watcher.ts`, bảng `muse_messages`, `muse_chat_reads` (migration 24); bỏ tool `report_muse_result` (tổng 65); `MenuList` có bảng con (`children`).
- 2026-12-26: **cột "Video hôm nay" (số / tổng độ dài), Hạn mức ghi phần đã dùng, đọc được trang Muse tiếng Việt** (`docs/plans/muse-do-dai-video.md`): độ dài ở cột `muse_messages.seconds`.
- 2026-12-26: **phím tắt lùi, tiến, tải lại, trang chủ, chọn tab** (`docs/plans/phim-tat-dieu-huong.md`): Alt+←/→, F5, Ctrl+R, Ctrl+Shift+R, Alt+Home, Ctrl+1…9, cùng đường `pageShortcut` với đợt 1; `reload_tab` có `ignore_cache`.
- 2026-12-26: **icon mới** (đuôi mèo cuộn trong hình tròn xanh): bản vẽ gốc `docs/design/icon/icon.svg`, xuất ra `build/icon.ico` và `build/icon.png`.
- 2026-12-27: **trang phía sau vẫn chạy khi mở bảng chọn, hộp thoại** (`docs/plans/trang-phia-sau.md`): `TabArea` chiếu trực tiếp trang đang xem, `src/main/page-mirror.ts` giới hạn ai xem được; bảng lọc thanh bên nền đặc.
- 2026-12-27: **khay hệ thống, tự chạy cùng Windows** (`docs/plans/khay-he-thong.md`): X thu xuống khay (`BackgroundMode` ở `src/main/tray.ts`, `win.on('close')` ở `index.ts`), Windows tự mở app bằng cờ `--startup` thì không bật cửa sổ; tool `update_app_settings` (tổng 66).
- 2026-12-29: **lưu tài khoản ở mọi tab của mọi trình duyệt** (0.69.0, `docs/plans/luu-tai-khoan-moi-tab.md`, sơ đồ `docs/design/luu-tai-khoan/`): `PageSave` cho từng tab (`blank-browsers.ts` nhớ cả trình duyệt của tài khoản), `src/main/save-account.ts`, `save-sign-in.ts`, thứ tự hỏi ở `src/shared/save-steps.ts`; tool `save_browser_account` lưu được mọi trang. Tên loại luôn có icon đứng trước (`TypeText`, `TypeName`).
- 2026-12-29: **khi khởi động: màn chào, tiếp tục như lần trước (mặc định), tài khoản chọn sẵn** (`docs/plans/khi-khoi-dong.md`): `src/main/startup.ts` nhớ phiên và dựng lại ở lần mở khóa đầu, `StartupSetting`; `update_app_settings` có `on_startup`, `startup_account_ids`.
- 2026-12-29: **mỗi tài khoản là một tab, một trình duyệt chứa được nhiều tài khoản** (0.71.0, `docs/plans/moi-tai-khoan-mot-tab.md`): nhiều `TabEntry` cùng `slot`, thứ tự tab ở `TabManager.strips` và `TabsSnapshot.pageOrder`; `openTabIn`, `showPage`, `closeInStrip`; `list_tabs` có `browser_number`, `open_account_tab` có `in_browser_of`.
- 2026-12-29: **nút + và Ctrl+T mở tab "Trống" ở Google, đặt tên trình duyệt riêng** (0.72.0, `docs/plans/tab-moi-google.md`): tab mới có phiên riêng, `BlankBrowser.typeId` null; tên ở `TabManager.names`, `TabsSnapshot.browserNames`; tool `rename_browser` (tổng 67).
- 2026-12-29: **sửa flow lưu tài khoản** (0.73.0, ô 14, 19, 29, `docs/plans/luu-tai-khoan-moi-tab.md`): cập nhật được tài khoản đang mở; `moveToAccount` đổi tab tại chỗ; tắt mở app giữ nút Lưu và việc chép cookie (`BlankRecord.own`, `opened(…, resumed)`).
- 2026-12-29: **cầu nối MCP riêng, sống qua cập nhật** (`docs/plans/cau-noi-mcp-rieng.md`): `native/tabby-mcp.cs` (C#, biên dịch lúc đóng gói), `src/main/bridge-install.ts` chép ra `<userData>\mcp\tabby-mcp.exe`; `Tabby.exe --mcp-stdio` giữ cho cấu hình cũ.
- 2026-12-30: **một mục "Đọc lại số liệu Muse", đọc hạn mức của mọi tài khoản trước** (0.75.0, `docs/plans/gop-doc-lai-muse.md`): `phase` ở `muse-watcher.ts`; chú thích nổi dùng chung `Tooltip` (nền tối, mũi nhọn), chữ (i) trong menu là `MenuEntry.info`.
- 2026-12-19: **bỏ mật khẩu chính** trong code: mã PIN 6 số là mật khẩu duy nhất (khóa mở kho), một hộp thoại PIN dùng chung (`PinInput`, 6 ô số, không nút Hủy); khóa app luôn là khóa tạm.

## Lệnh kiểm tra chuẩn
`npm run lint && npm run typecheck && npm test && npm run build` — phải xanh trước mỗi commit và trước khi báo xong. Trước khi mở PR chạy thêm `npm run deepseek:check`. CI còn chạy app thật bằng `npm run e2e` (chỉ trên Linux, khoảng 2 phút, `scripts/e2e/run.mjs`).

## File chỉ Claude được sửa
DeepSeek hay agent khác **không được sửa** các file này; cần thay đổi thì ghi vào báo cáo để Claude làm:
`src/shared/*`, `src/main/app-url.ts`, `src/main/app-window.ts`, `src/main/window-options.ts`, `src/preload/*`, `src/renderer/src/env.d.ts`, `src/main/partitions.ts`, `src/main/tab-security.ts` (popup, điều hướng), `src/main/page-events.ts` (khóa trang, áp proxy trước khi tải), `src/main/ipc.ts` và `src/main/ipc/*` (kiểm tra người gửi, khóa app, đầu vào), `src/main/mcp/server.ts`, `src/main/mcp/tools.ts`, `src/main/mcp/manage-tools.ts`, `src/main/mcp/muse-tools.ts`, `src/main/mcp/history-tools.ts`, `src/main/mcp/scope.ts` (lọc quyền), `src/main/mcp/approval.ts`, `src/main/mcp/audit.ts`, `src/main/mcp/activity.ts` (dừng AI), `src/main/mcp/controller.ts` (token), `src/main/vault.ts`, `src/main/lock-snapshot.ts`, `src/main/page-mirror.ts`, `src/main/lock-overlay.ts`, `src/main/type-icons.ts`, `src/main/type-icons-setup.ts`, `src/main/secrets.ts`, `src/main/security.ts`, `src/main/clipboard.ts`, `src/main/totp.ts`, `src/main/cookies.ts`, `src/main/google-signin.ts`, `src/main/page-control.ts`, `src/main/debugger-lease.ts`, `src/main/proxies.ts`, `src/main/proxy-store.ts`, `src/main/proxy-service.ts`, `src/main/proxy-check.ts`, `src/main/proxy-error-page.ts`, `src/main/muse-reader.ts`, `src/main/sign-ins.ts`, `src/main/save-sign-in.ts`, `src/main/alerts.ts`, `src/main/alerts-setup.ts`, `src/main/browser-lookup.ts`, `src/main/cookies-controller.ts`, `src/main/muse-setup.ts`, `src/main/account-files.ts`, `src/main/address-controller.ts`, `src/main/app-shell.ts`, `src/main/blank-setup.ts`, `src/main/browser-sessions.ts`, `src/main/lock-setup.ts`, `src/main/mcp-setup.ts`, `src/main/partition-cleanup.ts`, `src/main/proxy-setup.ts`, `src/main/save-account-setup.ts`, `src/main/security-setup.ts`, `src/main/tabs-setup.ts`, `native/tabby-mcp.cs`.

## Đọc gì
0. `docs/quy-tac-lam-viec.md` — quy tắc chủ dự án đã dặn và bài học kỹ thuật. Đọc đầu mỗi phiên.
1. `docs/quyet-dinh.md` — quyết định đã chốt. Đây là nguồn đúng nhất; nếu khác với ke-hoach.md thì theo file này.
2. `docs/ke-hoach.md` — kế hoạch chi tiết.
3. `docs/yeu-cau-goc.md` — lời của chủ dự án.
4. `docs/giai-doan-2.md` — kế hoạch giai đoạn 2 (đang làm). `docs/giai-doan-1.md` — kế hoạch chi tiết giai đoạn 1 (bản mẫu): tiêu chí hoàn thành, phạm vi, dữ liệu, việc theo ngày, cách đo RAM. Hướng dẫn chủ dự án thử: `docs/huong-dan-thu-gd1.md`, `docs/huong-dan-thu-gd2.md`; kết quả rà soát cuối: `docs/ra-soat-gd1.md`, `docs/ra-soat-gd2.md`.
5. `docs/chien-luoc-ai.md` — chia việc Claude / DeepSeek, Superpowers, code-graph; danh sách file chỉ Claude được sửa (đang áp dụng).
6. `docs/quy-dinh-git.md` — quy định nhánh, commit, PR. Bắt buộc theo.
7. `docs/to-do.md` — việc chờ làm theo ưu tiên (đọc trước khi chọn việc tiếp theo).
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
