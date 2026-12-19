# UI đợt 1: bánh răng, dấu # cho ID, chấm trạng thái khi hover, mục Cập nhật

Chủ dự án duyệt 2026-12-19 (kế hoạch 4 đợt, đây là đợt 1). Quyết định: `docs/quyet-dinh.md` (2026-12-19, "Giao diện đợt 1").
Chia việc theo `docs/chien-luoc-ai.md`: Claude viết test, chữ ký và phần chỉ Claude được sửa (đã commit trên nhánh); DeepSeek (`deepseek-flash` qua `scripts/ds-task.mjs`) viết thân Task 1 và Task 2.

## Thiết kế (ngắn)

- **Icon Cài đặt hình bánh răng**: đổi `SettingsIcon` (hiện là mặt trời 8 tia) thành bánh răng nét viền 16×16 cùng kiểu các icon khác.
- **Dấu # trước ID ở mọi chỗ hiện ID**: mọi chỗ hiện ID tài khoản đều đi qua `accountDisplayName` (`src/shared/account-name.ts`), nên chỉ đổi hàm này: `#12 (Shop A) - a@x.vn`. Áp dụng cho thanh bên, tab, Ctrl+K, Thùng rác, MCP (tên tài khoản), Đo RAM (cột tên). Không đổi tên file tải (`12_hoadon.pdf`) và cột `accountId` của CSV, vì đó là dữ liệu chứ không phải chữ hiển thị. **Đã làm (Claude).**
- **Chấm trạng thái khi hover**: hiện CSS ẩn chấm xanh khi hover/focus dòng tài khoản (`.account-item:hover .status-dot { visibility: hidden }`) để nhường chỗ nút "Thao tác". Bỏ quy tắc đó; chấm nằm trái nút "Thao tác" vì dòng đã chừa `padding-right: var(--space-6)`.
- **Mục "Cập nhật" trong Cài đặt**: mục thứ 6, sau "Đo RAM". Hiện "Phiên bản hiện tại: X", nút "Kiểm tra cập nhật" (đang kiểm tra thì tắt nút, chữ "Đang kiểm tra…"), rồi theo trạng thái: đang dùng bản mới nhất / có bản mới (ghi chú + "Cập nhật" hoặc "Tải bản MSI mới") / đang tải (tiến độ) / đã tải ("Khởi động lại ngay") / lỗi ("Thử lại"). Hộp thoại cập nhật tự bật như cũ vẫn giữ.
  - IPC mới (Claude, đã làm): `updates:check` → `checkForUpdates(): Promise<UpdateState>`; `app:version` → `getAppVersion(): Promise<string>`.

Cách khác đã cân nhắc cho mục Cập nhật: chỉ thêm nút "Kiểm tra cập nhật" vào mục Chung (ít việc hơn nhưng chủ dự án yêu cầu một tab riêng); hay dùng lại nguyên `UpdateDialog` trong Cài đặt (hộp thoại lồng hộp thoại, không hợp với Cài đặt dạng modal). Chọn component riêng `UpdateSettings`, dùng lại chữ `update.*` có sẵn.

## Ràng buộc chung

- Lệnh kiểm tra: `npm run lint && npm run typecheck && npm test && npm run build`.
- Task giao diện: đọc `.claude/skills/tabby-ui/SKILL.md` (token, mẫu component). Không màu hex mới, dùng token.
- DeepSeek **không sửa** file test Claude viết sẵn và file chỉ Claude được sửa (danh sách ở CLAUDE.md).
- Chữ tiếng Việt và tiếng Anh đều phải có (vi.json và en.json cùng khóa).

## Điểm cần soát khi review

1. Bấm "Kiểm tra cập nhật" liên tục: chỉ một lần gọi tới khi xong (nút tắt).
2. Bản chạy từ mã nguồn luôn `idle`: phải nói "đang dùng bản mới nhất", không treo.
3. Đang tải dở mà mở mục Cập nhật: hiện tiến độ, không cho kiểm tra chồng (main đã bỏ qua check khi đang tải).
4. Chấm trạng thái không đè lên nút "Thao tác" ở bề rộng thanh bên nhỏ nhất.
5. Tên tài khoản dài + "#" vẫn cắt bằng dấu "…" như cũ.

---

## Task 1: Icon bánh răng và chấm trạng thái khi hover

**Files:**
- Modify: `src/renderer/src/components/icons.tsx` (chỉ `SettingsIcon`)
- Modify: `src/renderer/src/styles.css` (bỏ khối `.account-item:hover .status-dot, .account-item:focus-within .status-dot { visibility: hidden; }`)
- Read: `.claude/skills/tabby-ui/SKILL.md`

- [ ] **Bước 1:** Đổi thân `SettingsIcon` thành bánh răng: giữ `<Icon>` bọc ngoài và `<circle cx="8" cy="8" r="2.2" />` ở giữa; thay `<path>` tia nắng bằng **một** `<path>` vẽ viền bánh răng 8 răng quanh tâm (8, 8), bán kính trong ≈ 4.6, răng ra tới ≈ 6.5, nằm gọn trong khung 1.5–14.5. Không thêm thuộc tính màu hay `stroke-width` (đã có ở `Icon`).
- [ ] **Bước 2:** Xóa khối CSS ẩn `.status-dot` khi hover/focus nói trên. Không sửa quy tắc nào khác.
- [ ] **Bước 3:** Chạy `npm run lint && npm run typecheck && npm test && npm run build`. Kỳ vọng: xanh, số test không đổi.
- [ ] **Bước 4:** Commit `feat(ui): use a gear for the settings icon and keep the status dot on hover`.

Lệnh giao:
```
node scripts/ds-task.mjs --plan docs/plans/ui-dot-1.md --task 1 --write src/renderer/src/components/icons.tsx,src/renderer/src/styles.css --read .claude/skills/tabby-ui/SKILL.md
```

## Task 2: Mục "Cập nhật" trong Cài đặt

**Files:**
- Modify: `src/renderer/src/components/UpdateSettings.tsx` (viết thân; giữ nguyên `UpdateSettingsProps`)
- Modify: `src/renderer/src/components/SettingsScreen.tsx` (thêm `'updates'` vào `SettingsSection`, prop `updates: ReactNode`, mục menu nhãn `t('updates.open')` sau "Đo RAM")
- Modify: `src/renderer/src/App.tsx` (truyền `updates={<UpdateSettings … />}`)
- Modify: `src/renderer/src/i18n/vi.json`, `src/renderer/src/i18n/en.json`
- Test (Claude viết sẵn, không sửa): `src/renderer/src/components/UpdateSettings.test.tsx`, `src/renderer/src/App.updates.test.tsx`
- Read: `src/shared/types.ts`, `src/shared/ipc-contract.ts`, `src/renderer/src/components/UpdateDialog.tsx`, `src/renderer/src/hooks/useUpdateState.ts`, `.claude/skills/tabby-ui/SKILL.md`

**Interfaces:**
- Dùng: `window.api.checkForUpdates(): Promise<UpdateState>`, `window.api.getAppVersion(): Promise<string>`, `window.api.downloadUpdate()`, `window.api.installUpdate()`, `useUpdateState()` (đã có).
- Tạo: `UpdateSettings(props: UpdateSettingsProps)` như chữ ký trong file.

- [ ] **Bước 1:** Chạy test, xác nhận đỏ: `npx vitest run src/renderer/src/components/UpdateSettings.test.tsx src/renderer/src/App.updates.test.tsx` → 10 test đỏ.
- [ ] **Bước 2:** Thêm khóa i18n (vi / en):
  - `updates.open`: "Cập nhật" / "Updates" (nhãn mục menu và tiêu đề `<h2>`)
  - `updates.current`: "Phiên bản hiện tại: {{version}}" / "Current version: {{version}}"
  - `updates.check`: "Kiểm tra cập nhật" / "Check for updates"
  - `updates.checking`: "Đang kiểm tra…" / "Checking…"
  - `updates.upToDate`: "Bạn đang dùng bản mới nhất." / "You're on the latest version."
  - `updates.checkFailed`: "Không kiểm tra được bản mới. Thử lại sau." / "Couldn't check for updates. Try again later."
  - Dùng lại `update.title`, `update.noNotes`, `update.now`, `update.downloadMsi`, `update.manualHint`, `update.downloading`, `update.downloaded`, `update.restart`, `update.error`, `update.retry`.
- [ ] **Bước 3:** Viết thân `UpdateSettings`: `<section aria-labelledby>` có `<h2>` `updates.open`; dòng `updates.current` (version `null` → "…"); nút kiểm tra (state cục bộ `checking`, `checked`, `failed`); sau khi kiểm tra mà trạng thái trả về là `idle` thì hiện `updates.upToDate` trong `role="status"`; `onCheck` ném lỗi thì hiện `updates.checkFailed` trong `role="alert"`. Phần theo `state`: `available` → `update.title` + danh sách ghi chú (hoặc `update.noNotes`) + nút `update.now` (hoặc `update.downloadMsi` khi `manual`, kèm `update.manualHint`) gọi `onDownload`; `downloading` → `<progress>` + `update.downloading`, không có nút tải; `downloaded` → `update.downloaded` + nút `update.restart` gọi `onInstall`; `error` → `update.error` trong `role="alert"` + nút `update.retry` gọi `onDownload`. Ghi chú hiện như chữ thường, không dùng HTML thô.
- [ ] **Bước 4:** Nối vào `SettingsScreen` (section `'updates'`) và `App.tsx`: lấy version bằng `window.api.getAppVersion()` khi mở mục; `state` từ `useUpdateState()` sẵn có trong App; `onCheck={() => window.api.checkForUpdates()}`.
- [ ] **Bước 5:** Chạy lại 2 file test → xanh; rồi `npm run lint && npm run typecheck && npm test && npm run build` → xanh.
- [ ] **Bước 6:** Commit `feat(ui): add an Updates section to Settings`.

Lệnh giao:
```
node scripts/ds-task.mjs --plan docs/plans/ui-dot-1.md --task 2 --write src/renderer/src/components/UpdateSettings.tsx,src/renderer/src/components/SettingsScreen.tsx,src/renderer/src/App.tsx,src/renderer/src/i18n/vi.json,src/renderer/src/i18n/en.json --read src/shared/types.ts,src/shared/ipc-contract.ts,src/renderer/src/components/UpdateDialog.tsx,src/renderer/src/hooks/useUpdateState.ts,.claude/skills/tabby-ui/SKILL.md --test src/renderer/src/components/UpdateSettings.test.tsx,src/renderer/src/App.updates.test.tsx
```

## Sau 2 task (phiên trên máy chủ dự án)

1. `git diff --name-only main...HEAD` chỉ gồm file đã liệt kê ở hai task và các commit Claude đã làm.
2. Chạy `node scripts/e2e/ui-audit.mjs` sau `npm run build` (hoặc chụp tay): thanh bên (hover một dòng đang chạy), nút Cài đặt, mục Cập nhật. Lưu ảnh vào `docs/screenshots/ui-dot-1/`.
3. Fragment `changes/<nhánh>.md` (bump: minor), `npm run release`, commit `chore(release): <version>`, đẩy nhánh, mở PR vào main. Gửi lại link PR, số dư DeepSeek trước/sau và token mỗi lần gọi.
