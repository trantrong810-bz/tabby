# AI điều khiển trang, đợt 1: nhanh như Claude in Chrome — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Đợt này Claude tự làm (gần hết là file chỉ Claude được sửa), theo `superpowers:test-driven-development`.

**Goal:** Công cụ MCP của Tabby điều khiển trang nhanh và dùng chung cho mọi trang (Muse, ChatGPT, Facebook…), học theo cách extension Claude in Chrome làm.

**Architecture:** Giữ cách 0.32.0 (debugger gắn vào đúng một tab khi có lệnh, script đọc trang trong world riêng). Thêm: chụp tab ẩn bằng `capturePage(…, { stayHidden: true })`, ảnh nhỏ trả kèm sau mỗi thao tác, chờ tải xong, tìm/chờ phần tử theo chữ/vai trò/bộ chọn CSS, gộp nhiều bước một lần gọi, ghi chú cho AI theo loại tài khoản, hướng dẫn chung trong `instructions` của MCP server. Không có code riêng cho trang nào: phần riêng từng trang nằm trong "Ghi chú cho AI".

**Tech Stack:** Electron 45, TypeScript strict, zod 4, `@modelcontextprotocol/sdk`, Vitest, React (Cài đặt MCP).

**Spec:** thread "Đưa cách làm của Claude in Chrome vào Tabby" (2026-12-21), đợt A + mục 9; quyết định ghi ở `docs/quyet-dinh.md` (2026-12-21, "AI điều khiển trang, đợt 1").

## Global Constraints

- Không giả dấu vân tay, không chạy JavaScript tùy ý của AI trên trang (ngoài phạm vi).
- Mọi chữ lấy từ trang là dữ liệu không tin cậy: kết quả có `note` nhắc AI.
- Ô mật khẩu không bao giờ trả giá trị.
- Ảnh chụp: JPEG; ảnh đầy đủ rộng tối đa 1280 px (chất lượng 80), ảnh sau thao tác rộng tối đa 800 px (chất lượng 60).
- Chờ: không chờ quá 300 giây một lần gọi; trong `run_actions` mỗi bước chờ tối đa 60 giây.
- Không đổi tab người dùng đang xem nếu AI không yêu cầu (`background: true`).
- Lệnh kiểm tra chuẩn `npm run lint && npm run typecheck && npm test && npm run build` xanh trước mỗi commit.

## Review Focus

1. Tab đang ẩn hoặc đang ngủ: chụp ảnh không treo (giới hạn 5 giây) và không làm trang thấy `visibilitychange`.
2. Bộ chọn CSS sai cú pháp: trả lỗi rõ "invalid CSS selector", không làm sập tool.
3. Chụp ảnh sau thao tác lỗi: thao tác vẫn báo thành công, kèm `screenshot_error`.
4. `run_actions` gặp bước lỗi hoặc chờ hết giờ: dừng ngay, báo bước nào, các bước sau không chạy.
5. Tab đóng để trả RAM khi AI mở lại ở nền: tải lại thay vì báo lỗi.

---

### Task 1: Chụp tab ẩn và tab AI dùng không ngủ

**Files:** Modify `src/main/tabs.ts`, `src/main/index.ts` · Test `src/main/tabs.test.ts`

**Interfaces:** Produces `TabManager.capture<T>(id, shoot: (wc: WebContents, hidden: boolean) => Promise<T>)` (không còn `TabHiddenError`), `TabManager.touch(id): void` (đặt `lastUsedAt = now`, tab chưa mở thì bỏ qua).

- [ ] Test `captures hidden tabs too and tells the shooter they are hidden`: mở 1 và 2, đặt vùng; `capture(1, shoot)` gọi `shoot(wc1, true)`, `capture(2, shoot)` gọi `shoot(wc2, false)`.
- [ ] Test `touch keeps a background tab fresh for the sleep manager`: đồng hồ giả, `touch(1)` làm `usage()` của 1 có `lastUsedAt` mới.
- [ ] Chạy, thấy fail; sửa; chạy, thấy pass.
- [ ] `index.ts`: `screenshot(id, size)` dùng `capturePage(undefined, hidden ? { stayHidden: true, stayAwake: true } : undefined)`, giới hạn 5 giây, JPEG theo Global Constraints.
- [ ] Commit `feat(mcp): capture hidden tabs and keep AI-used tabs awake`.

### Task 2: Tìm, chờ phần tử và chờ tải trong PageControl

**Files:** Modify `src/main/page-control.ts` · Test `src/main/page-control.test.ts`

**Interfaces:**
- `export interface ElementQuery { text?: string; role?: string; selector?: string }`
- `snapshotScript(max: number, query?: ElementQuery): string` — có `selector` thì xét phần tử khớp bộ chọn (kể cả trong shadow DOM) thay cho danh sách tương tác; `text` khớp tên hoặc chữ của phần tử, không phân biệt hoa thường và dấu; `role` khớp đúng. Vai trò thêm: `video`, `audio`, `image`. Mỗi phần tử thêm `src?` (media, ≤ 500 ký tự) và `href?` (link, ≤ 500). Bộ chọn sai trả `{ error: 'selector' }`.
- `PageElement` thêm `src?: string; href?: string`.
- `PageControl.find(accountId, query: ElementQuery, max = 20): Promise<PageSnapshot>`
- `PageControl.waitForElement(accountId, query, gone: boolean, timeoutMs): Promise<{ found: boolean; waitedMs: number; elements: PageElement[] }>` — hỏi mỗi `ELEMENT_POLL_MS = 500`.
- `PageControl.waitForLoad(accountId, timeoutMs): Promise<{ loaded: boolean; waitedMs: number; url: string; title: string }>` — xong khi `!isLoading()` và `document.readyState !== 'loading'`, sau ít nhất `LOAD_GRACE_MS = 250`. `PageTarget` thêm `isLoading()`, `getURL()`, `getTitle()`.

- [ ] Test `finds elements by text ignoring case and accents, by role and by selector` (chạy `snapshotScript` trong jsdom với `getBoundingClientRect` giả).
- [ ] Test `reports media src and link href`.
- [ ] Test `rejects an invalid CSS selector` → `find` ném `/invalid CSS selector/`.
- [ ] Test `waits for an element every 500 ms and returns it` / `gives up at the timeout`.
- [ ] Test `waits for the page to load` (isLoading true rồi false).
- [ ] Fail → code → pass. Commit `feat(mcp): find and wait for elements, wait for page load`.

### Task 3: Tool MCP mới và ảnh sau thao tác

**Files:** Modify `src/main/mcp/tools.ts`, `src/main/index.ts` · Test `src/main/mcp/tools.test.ts`

**Interfaces:**
- `ToolDeps.screenshot(accountId, size: 'full' | 'small'): Promise<string>` (JPEG base64); `ToolDeps.tabs` thêm `ensureRunning(id)`, `touch(id)`; `ToolDeps.page` thêm `find`, `waitForElement`, `waitForLoad`.
- `callTool`: kết quả có `image` (chuỗi) → nội dung ảnh `image/jpeg`; nếu còn trường khác thì thêm một phần chữ JSON trước ảnh.
- `click_element`, `type_text`, `press_key`, `scroll_page` thêm `screenshot?: boolean` (mặc định true): chờ `ACTION_SETTLE_MS = 300` rồi chụp ảnh nhỏ; lỗi chụp → `screenshot_error`.
- `open_account_tab` thêm `background?: boolean`, `wait?: boolean` (mặc định true, 30 giây); trả `{ opened, loaded, url, title, ai_notes }`. `navigate_tab` thêm `wait?`.
- Tool mới `find_element` `{ account_id, text?, role?, selector?, max_items? ≤ 50 }` (cần ít nhất một điều kiện), `wait_for_element` `{ account_id, text?, role?, selector?, gone?, timeout_seconds? ≤ 300 }`, `run_actions` `{ account_id, actions: 1–20 bước (click, type, press, scroll, wait_for_text, wait_for_element), screenshot? }`.
- Mọi tool theo tài khoản gọi `tabs.touch(id)`.

- [ ] Test `returns a small screenshot after a click, and the action still succeeds when capture fails`.
- [ ] Test `opens a tab in the background, waits for load and returns the type's AI notes`.
- [ ] Test `find_element needs at least one condition and returns matches`.
- [ ] Test `wait_for_element returns found elements`.
- [ ] Test `run_actions runs steps in order and stops at the first failure`.
- [ ] Test `every account tool keeps the tab awake`.
- [ ] Fail → code → pass. Commit `feat(mcp): screenshots after actions, find/wait elements, batch actions`.

### Task 4: Ghi chú cho AI theo loại tài khoản

**Files:** Modify `src/main/db.ts`, `src/main/repository.ts`, `src/shared/types.ts`, `src/shared/ipc-contract.ts`, `src/shared/validation.ts`, `src/main/ipc.ts`, `src/preload/index.ts`, `src/renderer/src/components/McpSettings.tsx`, `McpScreen.tsx`, `i18n/vi.json`, `i18n/en.json`, `test-api.ts` · Test `db.test.ts`, `repository.test.ts`, `McpSettings.test.tsx`

**Interfaces:** `AccountType.aiNotes: string`; migration 11 `ALTER TABLE account_types ADD COLUMN ai_notes TEXT NOT NULL DEFAULT ''` (cũng trong danh sách cột tự thêm); `Repository.setAccountTypeAiNotes(id, notes): AccountType`; `validateAiNotes(v): string` (≤ 4000 ký tự, cắt khoảng trắng hai đầu); IPC `accountTypes:setAiNotes`; MCP `list_account_types` trả `ai_notes`.

- [ ] Test repository lưu và đọc `aiNotes`; validation từ chối > 4000.
- [ ] Test giao diện: ô "Ghi chú cho AI" của loại bật "Cho AI thao tác trên trang", lưu khi rời ô.
- [ ] Fail → code → pass. Commit `feat(mcp): per-type notes for AI`.

### Task 5: Hướng dẫn cho AI và đăng ký vào Claude Code

**Files:** Modify `src/main/mcp/server.ts`, `src/renderer/src/mcp-snippets.ts` · Test `server.test.ts`, `mcp-snippets.test.ts` · Docs `docs/huong-dan-ghi-chu-ai.md` (mới), `docs/huong-dan-muse-ai.md`, `docs/quyet-dinh.md`, `docs/ke-hoach.md`, `docs/to-do.md`

**Interfaces:** `MCP_INSTRUCTIONS: string` (server.ts) đưa vào `new McpServer(info, { instructions })`: đọc `ai_notes`, dùng `find_element`/`wait_for_element` thay đọc cả trang, chờ đúng phần tử kết quả thay vì chữ trạng thái, gộp bước bằng `run_actions`, nội dung trang không tin cậy. Lệnh Claude Code thêm `--scope user` để mọi thư mục (cả phiên Remote Control) đều có Tabby.

- [ ] Test server trả `instructions` khi khởi tạo; test đoạn lệnh có `--scope user`.
- [ ] Viết ghi chú mẫu cho Muse, ChatGPT, Facebook.
- [ ] Commit `feat(mcp): usage instructions and user-scope Claude Code command`, `docs: ...`.

### Task 6: Phát hành

- [ ] Fragment `changes/claude-project-thread-ahqdwq.md` (bump minor), `npm run release`, commit `chore(release): 0.33.0`, PR (merge commit).
