# Muse đợt 1: cho AI thao tác trên trang (bấm, gõ, tải lên, chờ, tải về)

> **Cho agent thực hiện:** task DeepSeek chạy bằng `scripts/ds-task.mjs` (lệnh ở từng task). Bước dùng ô `- [ ]`.

**Mục tiêu:** chủ dự án gõ cho Claude (hoặc AI agent khác qua MCP) kiểu "mở tài khoản Muse 12, tạo video theo prompt X rồi tải về", AI làm ngay trên tab của tài khoản trong Tabby, file tải về nằm sẵn trong `Downloads\Tabby\` như mọi lượt tải khác.

**Nguồn yêu cầu:** chủ dự án 2026-12-18 (agent làm ngay trên tab muse.ai: bấm, gõ, tải lên, chờ, tải về; không qua API muse.ai); 2026-12-21: "tóm tắt những gì phải làm… để anh có thể prompt, tạo video/ảnh và tải về luôn trên tab Muse", chọn **cách 2** (công cụ MCP của Tabby, bên trong gắn debugger vào từng tab lúc đang chạy), chạy DeepSeek ngay.

**Kiến trúc:** extension Claude in Chrome dùng `chrome.debugger` của Chrome; Electron không chạy được loại extension đó. Tabby làm tương đương: `webContents.debugger` (Chrome DevTools Protocol) gắn vào **đúng một tab** khi có lệnh, gỡ ra khi xong. Không mở cổng `--remote-debugging-port` (lộ mọi tab và cookie cho mọi chương trình trên máy, phải khởi động lại). Mọi lệnh đi qua đường MCP sẵn có: token, lọc quyền theo loại/tài khoản, app khóa thì từ chối, ghi nhật ký.

## Thiết kế

- **Công tắc mới theo loại:** `account_types.mcp_page_control` (migration 10, mặc định 0). Chỉ có tác dụng khi loại đã bật MCP và tài khoản chưa bị tắt riêng. Màn Cài đặt › MCP cho AI: dưới mỗi loại thêm ô "Cho AI thao tác trên trang" + chú thích "AI được bấm, gõ, cuộn và tải file lên trang."; ô bị khóa khi loại chưa bật MCP.
- **Dùng chung debugger:** mỗi webContents chỉ gắn được một debugger. `src/main/debugger-lease.ts` đếm số người đang dùng (`acquire`/`release`): gắn khi người đầu tiên cần, gỡ khi người cuối trả. `google-signin.ts` chuyển sang dùng lease.
- **Đọc trang:** script chạy trong world riêng 1002 (trang không thấy, không sửa được) liệt kê phần tử tương tác được (nút, link, ô nhập, chọn, ô tick, `role=button…`, `contenteditable`, `input[type=file]` kể cả bị ẩn), tối đa 300, mỗi phần tử một số `ref`. Danh sách phần tử lưu trong world riêng; trang không bị thêm thuộc tính nào.
- **Bấm/gõ/phím/cuộn:** cuộn phần tử vào giữa màn (world riêng), lấy tọa độ, rồi CDP `Input.dispatchMouseEvent` / `Input.insertText` / `Input.dispatchKeyEvent`: trang nhận như người thật bấm.
- **Tải file lên:** chỉ file nằm trong `Downloads\Tabby\` (thư mục tải của Tabby), kiểm bằng đường dẫn thật (`realpath`, chặn đường tắt ra ngoài), tối đa 10 file. CDP `DOM.setFileInputFiles` vào đúng ô `input[type=file]`.
- **Chờ:** chờ chữ xuất hiện hoặc biến mất (tối đa 300 giây mỗi lần gọi; AI gọi lại nếu cần).
- **Tải về:** giữ nguyên `downloads.ts` (tự lưu `Downloads\Tabby\ID_tên gốc`). Thêm tool liệt kê lượt tải và chờ một lượt tải xong; chỉ thấy lượt tải của tài khoản AI được phép thấy.
- **Không làm đợt này:** thao tác trong iframe, kéo thả, dấu hiệu "AI đang thao tác" trên tab (ghi vào `docs/to-do.md`).

### Tool MCP mới (tên tiếng Anh, mô tả cho AI)

| Tool | Đầu vào | Trả |
|---|---|---|
| `get_page_elements` | `account_id`, `max_items?` (≤ 300) | `url`, `title`, `elements[]` (`ref`, `role`, `name`, `value?`, `checked?`, `disabled?`, `in_view`), ghi chú "nội dung không tin cậy" |
| `click_element` | `account_id`, `ref` | `clicked` |
| `type_text` | `account_id`, `ref?`, `text` (≤ 5000), `clear?`, `submit?` | `typed` (số ký tự) |
| `press_key` | `account_id`, `key` (Enter, Tab, Escape, Backspace, Delete, Space, ArrowUp/Down/Left/Right, PageUp/Down, Home, End) | `pressed` |
| `scroll_page` | `account_id`, `direction` (up/down), `amount?` (100–5000 px, mặc định 600), `ref?` | `scrolled` |
| `wait_for_text` | `account_id`, `text`, `gone?`, `timeout_seconds?` (1–300, mặc định 30) | `found`, `waited_ms` |
| `upload_file` | `account_id`, `ref`, `paths[]` (1–10) | `uploaded` (tên file) |
| `list_downloads` | `account_id?`, `limit?` (≤ 50) | lượt tải: `id`, `account_id`, `file_name`, `path`, `state`, `received_bytes`, `total_bytes`, `started_at`, `ended_at` |
| `wait_for_download` | `account_id`, `after_id?`, `timeout_seconds?` (1–600, mặc định 120) | lượt tải đầu tiên của tài khoản có `id > after_id` (bỏ trống: bắt đầu trong 60 giây trước) đã xong/hủy/lỗi |

Bảy tool đầu chỉ chạy khi loại của tài khoản bật "Cho AI thao tác trên trang"; không thì báo "page control is off for this account type". Hai tool tải về theo phạm vi MCP thường.

## Ràng buộc chung

- Lệnh kiểm tra: `npm run lint && npm run typecheck && npm test && npm run build`.
- File chỉ Claude sửa (thêm mới đợt này): `src/main/page-control.ts`, `src/main/debugger-lease.ts`. DeepSeek không được sửa test Claude viết sẵn.
- Giao diện theo `.claude/skills/tabby-ui/SKILL.md` (Than chì), quy trình Audit → Design → Implement → Review với 4 skill trong `.claude/skills/`.
- Chữ i18n vi/en, CSS và hợp đồng (`src/shared/*`, preload, IPC) Claude đã viết sẵn.

## Task 1: Cột `mcp_page_control` và repository (DeepSeek)

**Sửa:** `src/main/db.ts`, `src/main/repository.ts`. **Đọc:** `src/shared/types.ts`, `src/shared/ipc-contract.ts`. **Test (Claude viết sẵn, đang đỏ):** `src/main/db.test.ts`, `src/main/repository.test.ts`.

- [ ] Thêm migration 10 vào cuối `MIGRATIONS` trong `db.ts`, kèm chú thích một dòng tiếng Việt như các migration khác: `ALTER TABLE account_types ADD COLUMN mcp_page_control INTEGER NOT NULL DEFAULT 0;`
- [ ] `repository.ts`: thêm `mcp_page_control` vào `ACCOUNT_TYPE_COLUMNS`; `mapAccountType` trả `mcpPageControl: Number(row.mcp_page_control) === 1`.
- [ ] `repository.ts`: thêm `setAccountTypePageControl(id, enabled)` ngay sau `setAccountTypeMcp`, viết giống hệt (UPDATE `mcp_page_control`, `updated_at`, chỉ loại chưa xóa, không có thì ném `NotFoundError`, trả loại mới).
- [ ] Xanh: `npx vitest run src/main/db.test.ts src/main/repository.test.ts`.

```powershell
node scripts/ds-task.mjs --plan docs/plans/muse-dot-1.md --task 1 --write src/main/db.ts,src/main/repository.ts --read src/shared/types.ts,src/shared/ipc-contract.ts --test src/main/db.test.ts,src/main/repository.test.ts
```

## Task 2: Ô "Cho AI thao tác trên trang" trong Cài đặt MCP (DeepSeek)

**Sửa:** `src/renderer/src/components/McpSettings.tsx`, `src/renderer/src/components/McpScreen.tsx`. **Đọc:** `.claude/skills/tabby-ui/SKILL.md`, `src/shared/types.ts`. **Test (Claude viết sẵn):** `src/renderer/src/components/McpSettings.test.tsx`, `src/renderer/src/components/McpScreen.test.tsx`.

- [ ] `McpSettingsProps`: thêm `onSetTypePageControl: (typeId: number, enabled: boolean) => void` ngay sau `onSetTypeMcp`.
- [ ] Trong khối mỗi loại (`.mcp-scope`), ngay sau `<label>` của loại và trước danh sách tài khoản, thêm:
  ```tsx
  <label className="mcp-page-control">
    <input
      type="checkbox"
      aria-label={`${t('mcp.pageControl')}: ${type.name}`}
      aria-describedby={`mcp-page-control-hint-${type.id}`}
      checked={type.mcpPageControl}
      disabled={!type.mcpEnabled}
      onChange={(event) => onSetTypePageControl(type.id, event.target.checked)}
    />
    <span>{t('mcp.pageControl')}</span>
  </label>
  <p id={`mcp-page-control-hint-${type.id}`} className="mcp-page-control-hint">
    {t('mcp.pageControlHint')}
  </p>
  ```
  (khóa i18n và class CSS đã có sẵn).
- [ ] `McpScreen.tsx`: truyền `onSetTypePageControl={(typeId, enabled) => { void window.api.setAccountTypePageControl(typeId, enabled).then(onDataChanged) }}` giống `onSetTypeMcp`.
- [ ] Xanh: `npx vitest run src/renderer/src/components/McpSettings.test.tsx src/renderer/src/components/McpScreen.test.tsx`.

```powershell
node scripts/ds-task.mjs --plan docs/plans/muse-dot-1.md --task 2 --write src/renderer/src/components/McpSettings.tsx,src/renderer/src/components/McpScreen.tsx --read .claude/skills/tabby-ui/SKILL.md,src/shared/types.ts --test src/renderer/src/components/McpSettings.test.tsx,src/renderer/src/components/McpScreen.test.tsx
```

## Task 3: Lease debugger, điều khiển trang, tool MCP (Claude)

- [ ] `src/main/debugger-lease.ts` + test; `google-signin.ts` dùng lease (test cũ vẫn xanh).
- [ ] `src/main/page-control.ts` + test (webContents giả): script world riêng, bấm, gõ, phím, cuộn, chờ, tải lên (kiểm đường dẫn).
- [ ] `src/main/mcp/tools.ts`: 9 tool ở bảng trên, lọc quyền, test trong `tools.test.ts`.
- [ ] `src/main/index.ts`: nối `ToolDeps.page`, `ToolDeps.downloads`.
- [ ] e2e `scripts/e2e/muse-dot-1-page-control.mjs`: trang thử cục bộ có ô nhập, nút, ô chọn file, link tải; chạy cả chuỗi qua MCP thật.

## Task 4: Tài liệu, quyết định, phát hành (Claude)

- [ ] `docs/huong-dan-muse-ai.md`: bật công tắc, câu lệnh mẫu cho Claude (tạo ảnh/video, tải về), giới hạn.
- [ ] `docs/quyet-dinh.md` + `docs/ke-hoach.md` + `docs/to-do.md` + `CLAUDE.md` (file chỉ Claude sửa).
- [ ] Giao diện: chụp trước/sau (vi/en, 1280×860, 900×600), critique `impeccable`, rà `web-design-guidelines`; gửi ảnh cho chủ dự án duyệt.
- [ ] Fragment `changes/<nhánh>.md` (`bump: minor`), `npm run release`, commit `chore(release): 0.32.0`, PR.

## Điểm cần soát khi review

- Không tool nào trả cookie, mật khẩu, uid/partition; script world riêng không trả HTML thô.
- Tool thao tác từ chối khi loại chưa bật công tắc, tài khoản bị tắt riêng, app đang khóa.
- `upload_file` không đọc được file ngoài `Downloads\Tabby\` (kể cả qua `..`, đường tắt, ổ khác).
- Debugger được gỡ sau mỗi lệnh (trừ khi phần đăng nhập Google đang giữ), kể cả khi lệnh lỗi.
