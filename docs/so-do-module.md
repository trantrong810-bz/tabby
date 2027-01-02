# Sơ đồ module

Bản đồ để biết sửa ở đâu mà không phải dò cả repo. Mỗi file có một dòng đầu nói nó làm gì; ở đây chỉ ghi các cụm và đường nối. Thêm, đổi tên hay tách file thì sửa file này trong cùng PR.

## 1. Toàn cảnh

```
[1] Giao diện  src/renderer/src        React, không gọi Node hay Electron
      │  window.api.<hàm>
[2] Preload    src/preload/index.ts    dựng hàm từ bảng ở src/shared/ipc-api.ts
      │  kênh IPC cố định
[3] Cửa IPC    src/main/ipc.ts         kiểm tra người gửi, khóa app; rồi tới src/main/ipc/<vùng>.ts
      │
[4] Lõi        src/main                index.ts dựng mọi phần theo thứ tự, và tắt app
      │
[5] Cửa AI     src/main/mcp            MCP trên 127.0.0.1, có token; cầu nối native/tabby-mcp.cs
```

- [3] và [5] là hai cửa vào ngang hàng: người dùng qua IPC, AI qua MCP, cùng gọi vào [4]. `activity-recorder.ts` ghi ai vừa đổi dữ liệu.
- `src/shared` là hợp đồng giữa [1] đến [5]: kiểu, tên kênh, kiểm tra dữ liệu vào, hàm thuần. Không import Electron.
- [4] báo ngược lên [1] bằng `shell.send(IPC_EVENTS.…)`; giao diện nghe qua `window.api.on…`, thường trong một hook `use…`.

## 2. Quy ước trong `src/main`

- `X.ts` là logic, nhận phụ thuộc qua tham số, test được không cần Electron. `X-setup.ts` nối X với Electron. `X-store.ts` đọc ghi SQLite. `X-controller.ts` là phần cho IPC hoặc AI gọi.
- `index.ts` chỉ có thứ tự dựng và thứ tự tắt. Phần dựng trước cần phần dựng sau thì nhận hàm (`tabs: () => tabs`), chỉ gọi khi có sự kiện, không gọi lúc đang dựng.
- Tài khoản có id dương, trình duyệt "Trống" có id âm: tra cả hai qua `browser-lookup.ts`.

## 3. Các cụm trong `src/main`

| Mã | Cụm | File chính |
|---|---|---|
| 3a | Dữ liệu | `db.ts` (bảng, migration), `repository.ts` (loại, tài khoản, Thùng rác), `account-columns.ts`, `animal-names.ts` |
| 3b | Kho mã hóa, khóa app | `vault.ts`, `secrets.ts`, `security.ts`, `totp.ts`, `clipboard.ts`; màn khóa: `lock-setup.ts`, `lock-overlay.ts`, `lock-snapshot.ts` |
| 3c | Tab và trang web | `tabs.ts` (`TabManager`, điều phối), `page-events.ts` (tạo và khóa trang), `tab-security.ts` (popup, điều hướng), `browser-strips.ts` (thứ tự tab, tên trình duyệt), `page-stage.ts` (trang nào đang hiện), `tab-pages.ts`; menu chuột phải: `page-menu.ts` (nội dung), `page-menu-setup.ts` (hiện menu, lưu trang, in, mã nguồn, DevTools, mã QR, Lens, Gemini), `page-reader.ts` (trang của chế độ đọc), giao diện nhận qua `onPageTool` (`usePageTools.ts`); lỗi tải: `load-error-page.ts` |
| 3d | Phiên của từng tài khoản | `partitions.ts` (partition, quyền, user agent), `browser-sessions.ts`, `cookies.ts`, `cookies-controller.ts`, `cookie-flush.ts`, `google-signin.ts`, `partition-cleanup.ts` |
| 3e | Trình duyệt "Trống", lưu tài khoản | `blank-browsers.ts`, `blank-setup.ts`, `save-account.ts`, `save-account-setup.ts`, `save-sign-in.ts` |
| 3f | Proxy | `proxy-store.ts` (danh sách), `proxies.ts` (áp vào phiên), `proxy-check.ts`, `proxy-service.ts`, `proxy-monitor.ts`, `proxy-error-page.ts` |
| 3g | Khung app | `app-shell.ts` (cửa sổ và các lớp nổi), `app-window.ts`, `window-options.ts`, `theme.ts`, `tray.ts`, `startup.ts`, `updates.ts`, `file-dialogs.ts`, `toasts.ts` |
| 3h | Bàn phím, thao tác trên trang | `shortcuts.ts`, `page-keys.ts`, `page-focus.ts`, `page-find.ts`, `closed-pages.ts`, `zoom.ts`, `full-screen.ts`, `page-mirror.ts` |
| 3i | Ô địa chỉ | `address-controller.ts`, `page-history.ts`, `search-suggest.ts` |
| 3k | Ngủ, đóng tab, RAM | `lifecycle.ts`, `freeze.ts`, `metrics.ts`, `lifecycle-setup.ts` |
| 3l | Chuông, cảnh báo | `activity-recorder.ts`, `activity-log.ts`; `alerts.ts`, `alert-store.ts`, `alert-toast.ts`, `sign-ins.ts` |
| 3m | Muse | `muse-watcher.ts` (lúc nào đọc), `muse-reader.ts` (đọc trang ẩn), `muse-parse.ts`, `muse-chats.ts`, `muse-store.ts` |
| 3n | File, icon | `account-import.ts`, `account-export.ts`, `account-files.ts`, `downloads.ts`, `type-icons.ts` |
| 3p | Tiện ích Tải video | `videos.ts` (hàng đợi), `video-look.ts` (xem link), `video-cookies.ts` (cookie theo trang, mã hóa), `yt-dlp.ts` (tham số, đọc kết quả), `video-programs.ts` (gọi yt-dlp, ffprobe), `video-run.ts` (chạy, dừng), `video-guard.ts` (bộ lọc mạng của yt-dlp), `video-kit.ts` (tải bộ công cụ), `video-store.ts`, `video-notices.ts`, `videos-setup.ts`; tên và mã trang: `src/shared/video-sites.ts`; icon trang: `scripts/site-icons.py` tạo ảnh ở `src/renderer/src/assets/` |
| 3o | AI (MCP) | `mcp-setup.ts` (AI chạm được gì), `mcp/server.ts`, `mcp/controller.ts` (token), `mcp/scope.ts` (AI thấy gì), `mcp/tools.ts` (danh sách), `mcp/<vùng>-tools.ts`, `mcp/approval.ts`, `mcp/audit.ts`, `mcp/activity.ts` (dừng AI); `agent-views.ts`, `hide-usernames.ts`; `page-control.ts` (bấm, gõ trên trang), `debugger-lease.ts`; dấu hiệu AI: `ai-overlay.ts`; cầu nối: `bridge-install.ts`, `mcp/stdio-bridge.ts` |

Lớp trên cửa sổ, từ dưới lên: khung app (HTML), trang web, dấu hiệu AI, lớp khóa. Trang web luôn đè lên HTML của khung app, nên bảng chọn hay hộp thoại phủ vùng trang phải ẩn trang (4c).

## 4. Các cụm trong `src/renderer/src`

| Mã | Cụm | File chính |
|---|---|---|
| 4a | Trang | `main.tsx` chọn theo `#hash`: `App.tsx` (cửa sổ chính), `LockOverlayApp.tsx` (`#lock`), `AiOverlayApp.tsx` (`#ai-pill`, `#ai-panel`) |
| 4b | Khung | `ActivityBar`, `AppSidebar` → `Sidebar`, `BrowserView` → `PageStrip`, `BrowserToolbar`, `FindBar`, `TabArea` |
| 4c | Trạng thái của khung | `useScreens` (đang ở màn nào), `useAppDialogs` (hộp nào đang mở), `usePageCovers` (cái gì đang che trang), `useAppShortcuts`, `useBrowserActions`, `usePageFocus` |
| 4d | Màn | `AccountsScreen`, `ProxiesScreen`, `NotificationsScreen`, `UtilitiesScreen` (tiện ích: `UtilityMenu`, `VideoUtility` gồm `VideoForm`, `VideoPlaylist`, `VideoList`), `IntroScreen`, `LockScreen`; Cài đặt: `SettingsScreen` |
| 4e | Hộp thoại | vẽ ở `AppDialogs`; khung chung `Dialog`, `ConfirmDialog`, `PinExportDialog` |
| 4f | Dùng chung | `MenuList`, `PickerFrame`, `IconSelect`, `Tooltip`, `InfoTip`, `TypeText`, `TypeName`, `ProxyDot`, `PasswordInput`, `PinInput`; bảng: `SortableTh` (tiêu đề), `useColumnWidths` (kéo cột), `useRowTable`, `useTableRange` (chỉ vẽ hàng đang thấy), `row-selection.ts`, `CellEditor`; bảng tải: `TransferTable`, `TransferFilters` (logic ở `transfer-filter.ts`, loại file ở `file-kind.ts`), `TransferStatus`, `TransferDate` (hộp Tải về, danh sách video); `useLiveList` (nạp một lần rồi ghép thay đổi, `src/shared/list-change.ts`); `VideoSiteIcon` |
| 4g | Hàm thuần | `*.ts` ở gốc: `accounts-table.ts`, `activity-text.ts`, `muse-format.ts`… |
| 4h | CSS, chữ | `styles.css` chỉ `@import` các file `styles/<vùng>.css` theo thứ tự; màu ở `styles/tokens.css`; chữ ở `i18n/vi.json`, `en.json` |

## 5. Muốn làm thì sửa ở đâu

| Mã | Việc | Nơi sửa |
|---|---|---|
| 5a | Thêm hàm IPC | `ipc-contract.ts` và `ipc-api.ts` ở `src/shared`, handler ở `src/main/ipc/<vùng>.ts`, chỗ dùng |
| 5b | Thêm tool MCP | `src/main/mcp/<vùng>-tools.ts`, chạy lại test chốt `tool-list.test.ts` |
| 5c | Thêm cột, bảng SQLite | migration mới ở cuối `db.ts` (không sửa migration cũ), rồi `repository.ts` hoặc `…-store.ts` |
| 5d | Thêm hộp thoại chỉ mở, đóng | tên trong `DialogName` (`useAppDialogs.ts`), vẽ ở `AppDialogs.tsx` |
| 5e | Thêm màn | `useScreens.ts`, `App.tsx`, nút ở `ActivityBar.tsx` |
| 5f | Thêm phím tắt | trong khung app: `useAppShortcuts.ts`; khi con trỏ ở trang web: `shortcuts.ts` |
| 5g | Thêm một cụm ở main | `X.ts` và `X-setup.ts`, dựng ở `index.ts`, tắt đúng chỗ trong `close` hoặc `will-quit` |
| 5i | Thêm tiện ích | một dòng ở `utilities.tsx`, tên ở `utilities.name` của i18n, vẽ màn trong `UtilitiesScreen` ở `App.tsx` |
| 5h | Thêm kịch bản chạy app thật | `scripts/e2e/<tên>.mjs`, thêm vào `SUITE` ở `scripts/e2e/run.mjs` |

Chi tiết 5a, 5b, 5h ở `docs/quy-tac-lam-viec.md`. File chạm mật khẩu, cookie, phiên, quyền hay AI là **file chỉ Claude được sửa**: ghi vào danh sách ở `CLAUDE.md` và `PROTECTED` trong `scripts/ds-task.mjs`.

## 6. Test và chốt tự động

- Test cạnh file: `X.test.ts(x)`. Giao diện dùng `createMockApi` (`test-api.ts`).
- `scripts/checks/`: kích thước file, vòng import, CSS, dòng `DeepSeek:`. `scripts/e2e/`: mở app thật.
- `scripts/release/`: version, changelog, ghi chú phát hành.
