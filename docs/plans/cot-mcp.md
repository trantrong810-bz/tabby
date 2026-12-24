# Cột "Cho AI sử dụng (MCP)" và bảng loại ở màn "Tài khoản agent được thấy"

Chủ dự án giao ngày 2026-12-24: "Màn quản lý tài khoản. Thêm 1 cột tick MCP. có/không cho phép AI agents được thấy", "Màn "tài khoản agent được thấy" cho thành bảng. STT, Loại tài khoản, Agent được thấy(tick chọn/không). Không hiện cụ thể từng tài khoản ở đây". Chọn 1B, "Mặc định mọi tài khoản đều tick MCP", cột tên "Cho AI thấy(MCP)" rồi đổi thành "Cho AI sử dụng", có chữ (i) nói AI không đọc được thông tin đăng nhập, chỉ điều khiển theo chỉ định. Một PR, bản minor.

## Phạm vi

- **Quản lý tài khoản**: cột **Cho AI sử dụng (MCP)** cạnh "Luôn chạy", ô tick lưu ngay (`setAccountMcp`). Loại đang tắt cho AI thì ô bị khóa, giữ lựa chọn của tài khoản, di chuột có câu giải thích. Tiêu đề cột có nút (i). Menu chuột phải có "Cho AI sử dụng" / "Không cho AI sử dụng" cho mọi hàng đang chọn. Bảng đã lưu cột riêng thì chèn cột mới một lần.
- **Tài khoản agent được thấy**: bảng STT, Loại tài khoản, Agent được thấy, Thao tác trên trang, Ghi chú cho AI (1B). Ghi chú dài bị cắt trong ô, bấm vào thì mở ô soạn ở hàng ngay dưới. Không còn danh sách tài khoản.
- **Mặc định**: tài khoản mới đã được tick sẵn (`createAccount` ghi `mcp_enabled = 1`, migration 2 bật mọi tài khoản cũ). Không thêm migration: tài khoản mà chủ dự án đã tự bỏ tick giữ nguyên, để AI không tự thấy lại.
- Ngoài phạm vi: bộ lọc theo cột này.

## Ảnh hưởng MCP

Không thêm, sửa, bỏ tool: AI không được tự đổi việc nó thấy tài khoản nào, và cách lọc ở `scope.ts` không đổi. `MCP_INSTRUCTIONS` không nhắc tới màn này. Sửa `docs/huong-dan-muse-ai.md` vì có chỉ tới công tắc cũ.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, khóa cột và kiểu (`src/shared`), i18n, CSS, icon, nối dây `AccountsScreen.tsx` (34 KB), `App.tsx`, `index.ts`, ảnh, tài liệu |
| DeepSeek | Task 1: hàm thuần (chèn cột, sắp xếp, menu). Task 2: `InfoTip`. Task 3: cột trong `AccountsTable`. Task 4: bảng `McpScope` |

## Task 1: Hàm thuần của cột MCP

Sửa `src/main/account-columns.ts`, `src/renderer/src/accounts-table.ts`, `src/renderer/src/account-menu.ts`. Test: `src/main/account-columns.test.ts`, `src/renderer/src/accounts-table.test.ts`, `src/renderer/src/account-menu.test.ts`.

- `addMcpColumnOnce(get, set)`: như `addProxyColumnOnce`, khóa đánh dấu `accountColumns.mcpAdded`, chèn `'mcp'` ngay sau `'alwaysOn'`, không có `'alwaysOn'` thì thêm vào cuối. Phần chung của hai hàm gom vào một hàm nội bộ `addColumnOnce(get, set, doneKey, key, after)`; giữ nguyên hai hàm export và chú thích của chúng.
- `sortValue`, khóa `'mcp'`: AI thấy = 0, không thấy = 1 (như `alwaysOn`).
- `accountMenuItems`: có `onSetMcp` thì thêm một mục ngay sau mục "luôn chạy". Mọi tài khoản đang chọn đều `mcpEnabled` thì nhãn `accounts.mcpOff` và gọi `onSetMcp(all, false)`; còn lại nhãn `accounts.mcpOn` và gọi `onSetMcp(all, true)`.
- Không đổi hành vi khác, giữ nguyên các chú thích đang có.

## Task 2: Nút (i) có câu giải thích

Sửa `src/renderer/src/components/InfoTip.tsx`. Đọc: `src/renderer/src/floating.ts`, `.claude/skills/tabby-ui/SKILL.md`. Test: `src/renderer/src/components/InfoTip.test.tsx`.

- Khung: `<span className="info-tip">` chứa `<button type="button" className="info-tip-button" aria-label={label}>` có `<InfoIcon />` (từ `./icons`), và khi mở thì thêm `<span role="tooltip" className="info-tip-bubble">` chứa `text`, `id` lấy bằng `useId`; lúc mở nút có `aria-describedby` là id đó.
- Mở khi `mouseenter`, `focus` hoặc `click`; đóng khi `mouseleave`, `blur`. Bấm khi đang mở thì vẫn mở.
- Escape khi đang mở: đóng và `stopPropagation`; khi đã đóng thì để sự kiện đi tiếp.
- `click` và `doubleClick` ở nút luôn `stopPropagation` (tiêu đề cột bấm là sắp xếp).
- Đặt vị trí bằng `useFloating(bubbleRef, open)` để không bị vùng cuộn cắt.

## Task 3: Cột "Cho AI sử dụng (MCP)" trong bảng tài khoản

Sửa `src/renderer/src/components/AccountsTable.tsx`. Đọc: `src/renderer/src/components/InfoTip.tsx`. Test: `src/renderer/src/components/AccountsTable.test.tsx`.

- Nhận prop `onToggleMcp` (đã khai báo). `case 'mcp'`: ô tick như `case 'alwaysOn'` (class `table-check`, chặn `doubleClick`), `checked={account.mcpEnabled}`, `aria-label` là `t('accounts.mcpToggle', { name: accountDisplayName(account) })`, đổi thì gọi `onToggleMcp(account)`.
- `ctx.typeFor?.(account.typeId)?.mcpEnabled === false`: ô `disabled`, vẫn giữ `checked` theo tài khoản, và bọc trong `<span title={t('accounts.mcpTypeOff', { type: <tên loại> })}>`. Các trường hợp khác `title` là `t('accounts.col.mcp')`.
- Ô và tiêu đề của cột `mcp` có class `col-check` như `alwaysOn` (ô thêm `col-mcp`).
- Tiêu đề cột `mcp`: ngay sau nút sắp xếp (không nằm trong nút đó) là `<InfoTip label={t('accounts.mcpInfoLabel')} text={t('accounts.mcpInfo')} />`.
- Không đổi phần khác, giữ nguyên các chú thích đang có.

## Task 4: Bảng loại ở màn "Tài khoản agent được thấy"

Sửa `src/renderer/src/components/McpScope.tsx`. Đọc: `src/renderer/src/components/TypeIcon.tsx`, `.claude/skills/tabby-ui/SKILL.md`. Test: `src/renderer/src/components/McpScope.test.tsx`, `src/renderer/src/components/McpScreen.test.tsx`.

- Giữ `<section className="mcp-settings">`, câu `mcp.scopeHint` ở đầu, `mcp.noTypes` khi không có loại (không vẽ bảng), `mcp.note` ở cuối. Dưới bảng có `<p className="mcp-page-control-hint">` với `mcp.pageControlHint`.
- `<table className="mcp-scope" aria-label={t('mcp.scope')}>`, tiêu đề `th scope="col"`: `mcp.colNo`, `mcp.colType`, `mcp.colVisible`, `mcp.colPage`, `mcp.aiNotes`. Hai cột tick có class `col-check` ở cả `th` và `td`.
- Mỗi loại một hàng: số thứ tự từ 1; `<span className="table-type"><TypeIcon type={type} /><span>{type.name}</span></span>`; ô tick (class `table-check`) tên `${t('mcp.colVisible')}: ${type.name}`; ô tick tên `${t('mcp.colPage')}: ${type.name}`, khóa khi loại đang tắt; nút ghi chú.
- Nút ghi chú: `type="button"`, `className="link-button mcp-scope-notes"`, `aria-label` là `${t('mcp.aiNotes')}: ${type.name}`, `aria-expanded`, `title` là toàn bộ ghi chú (không có thì bỏ), chữ là dòng đầu của `type.aiNotes`, trống thì `t('mcp.aiNotesAdd')`; khóa khi loại đang tắt.
- Bấm nút thì mở hoặc đóng hàng `<tr className="mcp-notes-row">` ngay dưới, một ô `colSpan={5}` chứa `AiNotesField` (`key` chỉ theo `type.id`: ghi chú vừa lưu xong mà dựng lại ô thì `autoFocus` giật con trỏ về). Mỗi lúc chỉ mở một loại; loại bị tắt thì không vẽ hàng này.
- `AiNotesField` giữ cách lưu khi rời ô, thêm `autoFocus` cho `textarea`.
