# Màn hình quản lý tài khoản, phần 1: bảng, cột, sửa/xóa hàng loạt

> **Cho agent thực hiện:** dùng superpowers:executing-plans (hoặc `scripts/ds-task.mjs` cho task DeepSeek, mục 5a `docs/chien-luoc-ai.md`). Bước dùng ô `- [ ]`.

**Mục tiêu:** Một màn hình dạng bảng, mỗi dòng một tài khoản của loại đang xem; chọn cột hiện/ẩn và thứ tự (nhớ riêng từng loại), lọc, sắp xếp, chọn nhiều để sửa hoặc xóa hàng loạt.

**Kiến trúc:** Màn hình hiện thay vùng trang web (trang web ẩn bằng `setTabArea(null)` như khi mở Cài đặt). Dữ liệu lấy từ `useAccountData`, `useTabs`, `useMetrics` sẵn có. Main thêm một hàm sửa hàng loạt trong một transaction và hai kênh lưu cột (bảng `settings`). Logic lọc/sắp xếp/cột là hàm thuần trong `accounts-table.ts` để test riêng.

**Công nghệ:** Electron, React 19, TypeScript, `node:sqlite`, Vitest + Testing Library, i18next.

**Nguồn yêu cầu:** lời chủ dự án trong kênh tabby 2026-12-19/20, ghi ở `docs/quyet-dinh.md` (mục "Màn hình quản lý tài khoản"). Ảnh tham khảo chủ dự án gửi (bảng có Email, proxy, hạn mức, cookie, nút thao tác cuối dòng).

## Phạm vi các phần (chỉ làm phần 1 trong kế hoạch này)

1. **Phần 1 (kế hoạch này):** bảng theo loại, cột chung, chọn cột, lọc, sắp xếp, chọn nhiều, sửa/xóa hàng loạt.
2. Phần 2: cột Cookie (còn đăng nhập không, số cookie) + nút copy 2 dạng (JSON, dòng `Cookie:`), copy phải nhập PIN.
3. Phần 3: proxy riêng từng tài khoản (mật khẩu proxy mã hóa như mật khẩu tài khoản), thêm vào sửa hàng loạt.
4. Phần 4: cột Muse (muse.ai): "Hạn mức" = số đã dùng, app tự tính, dạng `Ngày | Tuần | Tất cả`, mỗi ô `số video / số ảnh / tổng thời lượng` (ảnh để trống, chủ dự án chọn M3 ngày 2026-12-20); trạng thái "Hết credit" tự bắt.

Phần 1 chừa chỗ: danh sách khóa cột là kiểu union, phần 2–4 chỉ thêm khóa mới (cột theo loại: `muse.*` chỉ hiện ở loại có trang chủ muse.ai).

## Thiết kế phần 1

- **Cột tính năng (activity bar, chủ dự án 2026-12-20, ảnh kiểu VS Code):** cột icon hẹp (48 px) sát mép trái, bên trái thanh bên; sau này thêm tính năng thì thêm icon vào cột. Cột có 2 nhóm: **nhóm trên** xếp từ trên xuống (Quản lý tài khoản; tính năng mới thêm vào đây), **nhóm dưới** dính đáy, xếp từ dưới lên: Cài đặt (sát đáy), Tải về (giữ số đang tải), Khóa, Thùng rác. Nhìn từ trên xuống, nhóm dưới là: Thùng rác, Khóa, Tải về, Cài đặt. **Mỗi nhóm tối đa 5 icon** (chủ dự án 2026-12-20): hằng `MAX_ICONS_PER_GROUP = 5`, có test kiểm tra hai danh sách nhóm. Các nút này bỏ khỏi chân thanh bên; chân thanh bên chỉ còn dòng RAM. Icon của màn đang mở có vạch sáng bên trái (`aria-current="page"`); mỗi nút có `title` + `aria-label`.
- **Mở màn hình:** icon "Quản lý tài khoản" (icon bảng) trên cột tính năng, và mục "Quản lý tài khoản" trong menu ⋯ của dòng loại ở thanh bên (mở thẳng loại đó). Bấm lại icon khi màn đang mở thì đóng. Nút X ở góc màn hoặc Esc thì đóng, quay lại trang web.
- **Đầu màn:** hàng chọn loại (mỗi loại một nút có icon + số tài khoản, `role="tablist"`), ô "Lọc theo tên…" và nút lọc + chip y như thanh bên (Đang mở, Đang ngủ, Luôn chạy), nút "Cột" (mở chọn cột).
- **Cột chung (phần 1):** chọn (ô tích), ID (`#12`), Tên, Tên đăng nhập, Nhãn, Ghi chú (một dòng, cắt bớt), Trạng thái tab, Luôn chạy, Mật khẩu/2FA, RAM, Sửa lần cuối, Thao tác. Cột chọn và Thao tác luôn hiện, không ẩn được.
- **Mặc định cột hiện:** ID, Tên, Tên đăng nhập, Nhãn, Trạng thái, Luôn chạy, RAM. Lưu theo loại trong bảng `settings`, khóa `accountColumns.<typeId>`; chưa lưu thì dùng mặc định.
- **Sắp xếp:** bấm tiêu đề cột: tăng → giảm → bỏ (về thứ tự thanh bên `sortOrder`). Không lưu khi đóng màn.
- **Chọn nhiều:** ô tích từng dòng, Shift+bấm chọn một đoạn, ô tích ở tiêu đề chọn/bỏ mọi dòng **đang hiện sau khi lọc**. Đổi loại thì bỏ chọn. Chọn ở bảng tách riêng với chọn ở thanh bên.
- **Thanh hàng loạt** (hiện khi có dòng chọn): "Đã chọn N", Mở tab, Đóng tab, Sửa, Xóa, Bỏ chọn.
- **Sửa hàng loạt** (hộp thoại): mỗi mục có ô "Đổi mục này", chỉ mục được tích mới ghi:
  - Nhãn: thêm (danh sách) và bớt (danh sách).
  - Ghi chú: thay bằng chữ mới.
  - Luôn chạy: bật / tắt.
  - Ngủ và đóng tab: "Theo Cài đặt chung" hoặc hai số phút (đóng > ngủ). Hai số đi cùng nhau.
  - Chuyển sang loại khác (thêm vào cuối loại mới).
  Lưu một lần, tất cả hoặc không gì (transaction). Xong hiện "Đã sửa N tài khoản".
- **Xóa hàng loạt:** hộp xác nhận, chuyển vào Thùng rác (`removeAccounts` sẵn có).
- **Mỗi dòng:** bấm đúp dòng = mở tab và đóng màn hình; nút Mở, Sửa (hộp `AccountForm` sẵn có), menu ⋯ (Đóng tab nếu đang mở, Bật/Tắt luôn chạy, Xóa).
- **1000 tài khoản:** chỉ vẽ dòng trong khung nhìn (cùng cách thanh bên: `ROW_HEIGHT` cố định, padding trên/dưới), dòng cao 36 px, tiêu đề dính trên cùng.

Cách khác đã cân nhắc: cho người dùng tự tạo cột chữ/số riêng mỗi loại. Bỏ, vì chủ dự án muốn số liệu do app tự tính (phần 4), không điền tay.

## Ràng buộc chung

- Lệnh kiểm tra: `npm run lint && npm run typecheck && npm test && npm run build`.
- File chỉ Claude sửa (CLAUDE.md): `src/shared/*`, `src/preload/index.ts`, `src/renderer/src/env.d.ts`, kiểm tra đầu vào trong `src/main/ipc.ts`.
- DeepSeek: chỉ ghi file trong `--write`, không sửa test viết sẵn, chạy `--dry-run` trước, `--read` thêm `.claude/skills/tabby-ui/SKILL.md` cho task giao diện. File lớn (`App.tsx`, `styles.css`, `i18n/*.json`, `repository.ts`) Claude tự nối.
- Chữ trên giao diện qua i18n (vi + en). ID luôn hiện có `#` trước (quyết định ui-dot-1).
- `MAX_BULK_IDS = 5000` (đã có) cho mọi danh sách id hàng loạt.

## Điểm cần soát khi review (không task nào test hết)

1. Sửa hàng loạt khi một tài khoản vừa bị xóa ở nơi khác (MCP): bỏ qua id đó, sửa phần còn lại, báo đúng số đã sửa.
2. Chuyển loại tài khoản đang mở tab: tab vẫn chạy, đăng nhập giữ nguyên (partition theo `uid`), thanh bên hiện ở loại mới.
3. Loại đang xem bị xóa khi màn đang mở: màn tự chuyển sang loại đầu tiên còn lại, hoặc trạng thái trống nếu hết loại.
4. Cột đã lưu có khóa lạ (bản sau thêm/bớt cột): bỏ khóa lạ, không lỗi; nếu không còn cột nào thì dùng mặc định.
5. Lọc ra 0 dòng rồi tích ô tiêu đề: không chọn gì, thanh hàng loạt không hiện.

Mỗi điểm trên có test ở task sở hữu nó (ghi trong task).

---

### Task 1: Hợp đồng (Claude)

**Files:**
- Modify: `src/shared/types.ts`, `src/shared/validation.ts`, `src/shared/ipc-contract.ts`, `src/preload/index.ts`, `src/renderer/src/env.d.ts` (nếu cần)
- Test: `src/shared/validation.test.ts`

**Interfaces:**
- Produces:
  - `type AccountColumnKey = 'id' | 'label' | 'username' | 'tags' | 'notes' | 'status' | 'alwaysOn' | 'secrets' | 'memory' | 'updatedAt'`
  - `const ACCOUNT_COLUMN_KEYS: readonly AccountColumnKey[]` (thứ tự mặc định trong bộ chọn cột), `const DEFAULT_ACCOUNT_COLUMNS: readonly AccountColumnKey[] = ['id','label','username','tags','status','alwaysOn','memory']`
  - `interface BulkAccountPatch { addTags?: string[]; removeTags?: string[]; notes?: string; alwaysOn?: boolean; idle?: { sleepAfterMinutes: number; closeAfterMinutes: number } | null; typeId?: number }` (`idle: null` = theo Cài đặt chung)
  - `validateBulkAccountPatch(v: unknown): BulkAccountPatch` (nhãn theo `validateTags`, ghi chú theo `validateNotes`, phút theo `MAX_IDLE_MINUTES`, `close > sleep`, không có khóa nào → lỗi)
  - `validateAccountColumns(v: unknown): AccountColumnKey[]` (bỏ khóa lạ và trùng; rỗng sau khi lọc → lỗi)
  - `validateIds(v: unknown): number[]` nếu chưa có (≤ `MAX_BULK_IDS`, mỗi id qua `validateId`)
  - `IPC.accountsUpdateMany = 'accounts:updateMany'`, `IPC.accountColumnsGet = 'accountColumns:get'`, `IPC.accountColumnsSet = 'accountColumns:set'`
  - `Repository.updateAccounts(ids: number[], patch: BulkAccountPatch): number` (số đã sửa)
  - `AccApi` thêm `getAccountColumns(typeId: number): Promise<AccountColumnKey[]>` và `setAccountColumns(typeId: number, keys: AccountColumnKey[]): Promise<AccountColumnKey[]>`

- [ ] **Bước 1: Viết test đỏ** trong `validation.test.ts`:
  - `validateBulkAccountPatch({})` ném `ValidationError`.
  - `validateBulkAccountPatch({ addTags: [' a ', 'a'] })` → `{ addTags: ['a'] }`.
  - `validateBulkAccountPatch({ idle: { sleepAfterMinutes: 30, closeAfterMinutes: 30 } })` ném (đóng phải > ngủ).
  - `validateBulkAccountPatch({ idle: null })` → `{ idle: null }`; `{ typeId: 0 }` ném.
  - `validateAccountColumns(['id', 'bogus', 'id', 'label'])` → `['id', 'label']`; `validateAccountColumns(['bogus'])` ném; `validateAccountColumns('id')` ném.
- [ ] **Bước 2:** `npx vitest run src/shared/validation.test.ts` → các test mới đỏ.
- [ ] **Bước 3:** Thêm kiểu, hằng, hàm kiểm tra, kênh IPC, hàm preload như mục Interfaces.
- [ ] **Bước 4:** Test validation xanh. Không commit riêng: `Repository` có hàm mới nên typecheck chỉ xanh sau task 2; task 1 và 2 chung một commit (bước 6 task 2).

### Task 2: Main: sửa hàng loạt và lưu cột (Claude)

**Files:**
- Modify: `src/main/repository.ts`, `src/main/ipc.ts`, `src/main/index.ts`
- Create: `src/main/account-columns.ts`
- Test: `src/main/repository.test.ts`, `src/main/account-columns.test.ts`

**Interfaces:**
- Consumes: task 1.
- Produces: `readAccountColumns(get: (key: string) => string | null, typeId: number): AccountColumnKey[]`, `writeAccountColumns(set: (key: string, value: string) => void, typeId: number, keys: AccountColumnKey[]): AccountColumnKey[]` (khóa `accountColumns.<typeId>`, JSON).

- [ ] **Bước 1: Test đỏ** (`repository.test.ts`, nhóm `updateAccounts`):
  - thêm nhãn `['vip']` cho 2 tài khoản, một đã có `vip` → không trùng; bớt nhãn chỉ bớt đúng nhãn đó.
  - `notes` thay cho mọi tài khoản đã chọn, tài khoản không chọn không đổi.
  - `idle: { 30, 90 }` ghi `sleepAfterMinutes=30, closeAfterMinutes=90`; `idle: null` ghi cả hai `null`.
  - `typeId` sang loại B: tài khoản xếp sau tài khoản cuối của B theo thứ tự chọn; `listAccounts(B)` có chúng.
  - `typeId` không tồn tại → `NotFoundError`, không tài khoản nào đổi (transaction).
  - id đã xóa mềm bị bỏ qua, trả số đã sửa đúng (điểm soát 1).
  - `updatedAt` đổi ở tài khoản đã sửa.
- [ ] **Bước 2: Test đỏ** (`account-columns.test.ts`): chưa lưu → `DEFAULT_ACCOUNT_COLUMNS`; JSON hỏng → mặc định; có khóa lạ → bỏ khóa lạ; chỉ toàn khóa lạ → mặc định (điểm soát 4); ghi rồi đọc lại đúng thứ tự.
- [ ] **Bước 3:** `npx vitest run src/main/repository.test.ts src/main/account-columns.test.ts` → đỏ.
- [ ] **Bước 4:** Viết `updateAccounts` trong `BEGIN/COMMIT` (ROLLBACK khi lỗi), đọc tài khoản còn sống theo `ids`, tính nhãn mới từng tài khoản, một câu UPDATE mỗi tài khoản; `account-columns.ts`; handler IPC dùng `validateIds`, `validateBulkAccountPatch`, `validateId`, `validateAccountColumns`, phát `IPC_EVENTS.dataChanged` sau khi sửa.
- [ ] **Bước 5:** Test xanh, `npm run lint && npm run typecheck` xanh.
- [ ] **Bước 6:** Commit (gồm cả task 1) `feat(main): edit many accounts at once and remember table columns per type`.

### Task 3: Hàm thuần của bảng (DeepSeek)

**Files:**
- Create: `src/renderer/src/accounts-table.ts` (Claude tạo sẵn chữ ký + chú thích, thân `throw new Error('TODO')`)
- Test (Claude viết sẵn, không sửa): `src/renderer/src/accounts-table.test.ts`
- Read: `src/shared/types.ts`, `src/shared/text.ts`

**Interfaces:**
- Consumes: `AccountColumnKey`, `ACCOUNT_COLUMN_KEYS`, `DEFAULT_ACCOUNT_COLUMNS` (task 1), `accountMatches`.
- Produces:
  - `type StatusFilter = 'open' | 'sleeping' | 'alwaysOn'`
  - `type SortState = { key: AccountColumnKey; dir: 'asc' | 'desc' } | null`
  - `interface RowContext { statusFor: (id: number) => TabStatus | null; memoryFor: (id: number) => number | null }`
  - `filterAccounts(accounts: Account[], text: string, statuses: ReadonlySet<StatusFilter>, ctx: RowContext): Account[]` (chữ theo `accountMatches`; chip AND như thanh bên: open = có tab, sleeping = `sleeping` hoặc `unloaded`, alwaysOn = `account.alwaysOn`)
  - `sortAccounts(accounts: Account[], sort: SortState, ctx: RowContext): Account[]` (không đổi mảng gốc; `null` → theo `sortOrder` rồi `id`; chữ so bằng `localeCompare` 'vi'; giá trị trống luôn ở cuối cả khi tăng lẫn giảm; trạng thái theo thứ tự active, running, sleeping, unloaded, chưa mở)
  - `nextSort(current: SortState, key: AccountColumnKey): SortState` (tăng → giảm → null; cột khác → tăng)
  - `toggleRange(selected: ReadonlySet<number>, orderedIds: number[], anchorId: number | null, clickedId: number, shift: boolean): Set<number>`

- [ ] **Bước 1:** Claude commit chữ ký + test đỏ. Test gồm: lọc chữ không dấu (`"trong"` khớp `"Trọng"`); chip open + alwaysOn là AND; `sortAccounts` theo `memory` giảm dần, tài khoản không có RAM ở cuối; theo `label` tăng, tên trống ở cuối; `null` giữ `sortOrder`; `nextSort` đủ 3 bước; `toggleRange` shift chọn đúng đoạn giữa anchor và dòng bấm theo `orderedIds`, không shift thì bật/tắt một dòng.
- [ ] **Bước 2:** DeepSeek viết thân:

```
node scripts/ds-task.mjs --plan docs/plans/ql-tai-khoan-dot-1.md --task 3 --write src/renderer/src/accounts-table.ts --read src/shared/types.ts,src/shared/text.ts --test src/renderer/src/accounts-table.test.ts
```

- [ ] **Bước 3:** Test xanh. Commit `feat(ui): add filtering, sorting and range selection for the accounts table`.

### Task 4: Bảng tài khoản (DeepSeek)

**Files:**
- Create: `src/renderer/src/components/AccountsTable.tsx` (Claude tạo sẵn `AccountsTableProps` + chú thích)
- Test (sẵn): `src/renderer/src/components/AccountsTable.test.tsx`
- Read: `src/shared/types.ts`, `src/renderer/src/accounts-table.ts`, `src/renderer/src/components/icons.tsx`, `src/renderer/src/format.ts`, `.claude/skills/tabby-ui/SKILL.md`

**Interfaces:**
- Consumes: task 3.
- Produces:

```ts
export const TABLE_ROW_HEIGHT = 36
export interface AccountsTableProps {
  accounts: Account[]            // đã lọc + sắp
  columns: AccountColumnKey[]    // cột đang hiện, đúng thứ tự
  sort: SortState
  onSort: (key: AccountColumnKey) => void
  selected: ReadonlySet<number>
  onToggle: (id: number, shift: boolean) => void
  onToggleAll: () => void        // chọn/bỏ mọi dòng đang hiện
  ctx: RowContext
  onOpen: (account: Account) => void
  onEdit: (account: Account) => void
  onCloseTab: (account: Account) => void
  onToggleAlwaysOn: (account: Account) => void
  onDelete: (account: Account) => void
}
```

- [ ] **Bước 1:** Claude commit props + test đỏ. Test gồm: `role="grid"` có tiêu đề cho từng cột trong `columns` theo đúng thứ tự, cột chọn và Thao tác luôn có; ID hiện `#12`; bấm tiêu đề gọi `onSort('label')`, tiêu đề đang sắp có `aria-sort="ascending"`; bấm ô tích dòng với Shift gọi `onToggle(id, true)`; ô tích tiêu đề `checked` khi mọi dòng đã chọn, `indeterminate` khi chọn một phần, `disabled` khi 0 dòng (điểm soát 5); bấm đúp dòng gọi `onOpen`; menu ⋯ có "Đóng tab" chỉ khi `statusFor` khác null; 1000 dòng chỉ vẽ dưới 60 dòng (`jsdom`, khung cao 600).
- [ ] **Bước 2:** DeepSeek viết thân (vẽ cửa sổ dòng theo cách `Sidebar.tsx` dòng 220–230: `start/end` từ `scrollTop`, padding trên/dưới):

```
node scripts/ds-task.mjs --plan docs/plans/ql-tai-khoan-dot-1.md --task 4 --write src/renderer/src/components/AccountsTable.tsx --read src/shared/types.ts,src/renderer/src/accounts-table.ts,src/renderer/src/components/icons.tsx,src/renderer/src/format.ts,.claude/skills/tabby-ui/SKILL.md --test src/renderer/src/components/AccountsTable.test.tsx
```

- [ ] **Bước 3:** Test xanh. Commit `feat(ui): add the virtualized accounts table`.

### Task 5: Chọn cột và sửa hàng loạt (DeepSeek, 2 lần gọi)

**Files:**
- Create: `src/renderer/src/components/ColumnPicker.tsx`, `src/renderer/src/components/BulkEditDialog.tsx` (Claude tạo sẵn props)
- Test (sẵn): `ColumnPicker.test.tsx`, `BulkEditDialog.test.tsx`
- Read: `src/shared/types.ts`, `src/shared/validation.ts`, `src/renderer/src/components/Dialog.tsx`, `src/renderer/src/components/icons.tsx`, `.claude/skills/tabby-ui/SKILL.md`

**Interfaces:**
- `ColumnPickerProps { columns: AccountColumnKey[]; onChange: (next: AccountColumnKey[]) => void; onReset: () => void }`: danh sách `ACCOUNT_COLUMN_KEYS`, mỗi cột một ô tích + nút Lên/Xuống; không cho bỏ cột cuối cùng còn hiện; nút "Mặc định".
- `BulkEditDialogProps { count: number; types: AccountType[]; currentTypeId: number; onSubmit: (patch: BulkAccountPatch) => Promise<number>; onClose: () => void }`

- [ ] **Bước 1:** Claude commit props + test đỏ.
  - ColumnPicker: bỏ tích "Nhãn" gọi `onChange` không có `'tags'`; ô tích của cột còn lại duy nhất `disabled`; "Lên" ở cột thứ 2 đổi chỗ với cột 1; "Mặc định" gọi `onReset`.
  - BulkEditDialog: nút Lưu `disabled` khi chưa tích mục nào; tích "Nhãn", gõ thêm `vip` → `onSubmit({ addTags: ['vip'] })`; tích "Ngủ và đóng tab", nhập 30 và 30 → hiện lỗi, không gọi `onSubmit`; chọn "Theo Cài đặt chung" → `{ idle: null }`; danh sách chuyển loại không có loại hiện tại; `onSubmit` trả 3 → hiện "Đã sửa 3 tài khoản"; `onSubmit` lỗi → hiện lỗi, hộp vẫn mở.
- [ ] **Bước 2:** DeepSeek, mỗi file một lần gọi:

```
node scripts/ds-task.mjs --plan docs/plans/ql-tai-khoan-dot-1.md --task 5 --write src/renderer/src/components/ColumnPicker.tsx --read src/shared/types.ts,src/renderer/src/components/icons.tsx,.claude/skills/tabby-ui/SKILL.md --test src/renderer/src/components/ColumnPicker.test.tsx
node scripts/ds-task.mjs --plan docs/plans/ql-tai-khoan-dot-1.md --task 5 --write src/renderer/src/components/BulkEditDialog.tsx --read src/shared/types.ts,src/shared/validation.ts,src/renderer/src/components/Dialog.tsx,.claude/skills/tabby-ui/SKILL.md --test src/renderer/src/components/BulkEditDialog.test.tsx
```

- [ ] **Bước 3:** Test xanh. Commit `feat(ui): add the column picker and bulk edit dialog`.

### Task 6: Màn hình quản lý tài khoản (DeepSeek)

**Files:**
- Create: `src/renderer/src/components/AccountsScreen.tsx` (Claude tạo sẵn props)
- Test (sẵn): `src/renderer/src/components/AccountsScreen.test.tsx` (giả `window.api`)
- Read: `src/shared/types.ts`, `src/renderer/src/accounts-table.ts`, `AccountsTable.tsx`, `ColumnPicker.tsx`, `BulkEditDialog.tsx`, `TypeIcon.tsx`, `ConfirmDialog.tsx`, `.claude/skills/tabby-ui/SKILL.md`

**Interfaces:**

```ts
export interface AccountsScreenProps {
  types: AccountType[]
  accounts: Account[]
  initialTypeId: number | null   // null = loại đầu tiên
  statusFor: (id: number) => TabStatus | null
  memoryFor: (id: number) => number | null
  onOpenAccount: (account: Account) => void   // App mở tab và đóng màn
  onEditAccount: (account: Account) => void   // App mở AccountForm
  onClose: () => void
}
```

Gọi thẳng `window.api`: `getAccountColumns`, `setAccountColumns`, `updateAccounts`, `removeAccounts`, `openTab`, `closeTab`, `setAccountLifecycle` (luôn chạy).

- [ ] **Bước 1:** Claude commit props + test đỏ: mở với 2 loại → tab loại 1 `aria-selected`, bảng chỉ có tài khoản loại 1; đổi sang loại 2 → bỏ chọn, gọi `getAccountColumns(2)`; gõ lọc → số dòng giảm; chọn 2 dòng → thanh hàng loạt "Đã chọn 2"; "Xóa" → hộp xác nhận → `removeAccounts([..])`; "Sửa" → hộp sửa hàng loạt → `updateAccounts(ids, patch)`; đổi cột → `setAccountColumns(typeId, keys)`; Esc gọi `onClose`; `types` mất loại đang xem → chuyển sang loại đầu còn lại, không còn loại thì hiện trạng thái trống (điểm soát 3).
- [ ] **Bước 2:** DeepSeek:

```
node scripts/ds-task.mjs --plan docs/plans/ql-tai-khoan-dot-1.md --task 6 --write src/renderer/src/components/AccountsScreen.tsx --read src/shared/types.ts,src/renderer/src/accounts-table.ts,src/renderer/src/components/AccountsTable.tsx,src/renderer/src/components/ColumnPicker.tsx,src/renderer/src/components/BulkEditDialog.tsx,src/renderer/src/components/TypeIcon.tsx,src/renderer/src/components/ConfirmDialog.tsx,.claude/skills/tabby-ui/SKILL.md --test src/renderer/src/components/AccountsScreen.test.tsx
```

- [ ] **Bước 3:** Test xanh. Commit `feat(ui): add the accounts management screen`.

### Task 6b: Cột tính năng (DeepSeek)

**Files:**
- Create: `src/renderer/src/components/ActivityBar.tsx` (Claude tạo sẵn props)
- Test (sẵn): `src/renderer/src/components/ActivityBar.test.tsx`
- Read: `src/renderer/src/components/icons.tsx`, `.claude/skills/tabby-ui/SKILL.md`

**Interfaces:**

```ts
export type Feature = 'accounts' | 'downloads' | 'trash' | 'lock' | 'settings'
export interface ActivityBarProps {
  active: Feature | null          // màn/hộp đang mở
  activeDownloads: number         // > 0 thì hiện số trên icon Tải về
  onSelect: (feature: Feature) => void
}
```

- [ ] **Bước 1:** Claude commit props + test đỏ: `<nav aria-label>` có 2 nhóm (`role="group"`): nhóm trên chỉ có nút Quản lý tài khoản; nhóm dưới, theo thứ tự DOM từ trên xuống, là Thùng rác, Khóa, Tải về, Cài đặt (Cài đặt là nút cuối, sát đáy); nút `active` có `aria-current="page"`, nút khác không có; `activeDownloads=3` hiện "3" trong nút Tải về, `0` thì không; bấm nút gọi `onSelect` đúng tên; `TOP_FEATURES.length` và `BOTTOM_FEATURES.length` đều ≤ `MAX_ICONS_PER_GROUP` (5).
- [ ] **Bước 2:** DeepSeek:

```
node scripts/ds-task.mjs --plan docs/plans/ql-tai-khoan-dot-1.md --task 6b --write src/renderer/src/components/ActivityBar.tsx --read src/renderer/src/components/icons.tsx,.claude/skills/tabby-ui/SKILL.md --test src/renderer/src/components/ActivityBar.test.tsx
```

- [ ] **Bước 3:** Test xanh. Commit `feat(ui): add the feature column on the left`.

### Task 7: Nối dây, giao diện, phát hành (Claude)

**Files:**
- Modify: `src/renderer/src/App.tsx`, `src/renderer/src/components/Sidebar.tsx` (mục menu loại), `src/renderer/src/components/icons.tsx` (`TableIcon`), `src/renderer/src/styles.css`, `src/renderer/src/i18n/vi.json`, `en.json`, `docs/quyet-dinh.md`, `docs/ke-hoach.md`
- Create: `changes/feat-ql-tai-khoan-1.md`
- Test: `src/renderer/src/App.test.tsx` (nếu có) hoặc thêm vào `Sidebar.test.tsx`: mục "Quản lý tài khoản" trong menu loại gọi `onManageType(type)`.

- [ ] **Bước 1:** Test đỏ cho mục menu loại → xanh sau khi thêm prop `onManageType?: (type: AccountType) => void` vào `SidebarProps`.
- [ ] **Bước 2:** App: state `accountsScreen: { typeId: number | null } | null`; khi mở thì trang web ẩn (gộp vào `pageHidden`), `<main>` vẽ `AccountsScreen` thay `PageStrip`/`toolbar`/`TabArea`; `onOpenAccount` = `openTab` rồi đóng màn. Đặt `ActivityBar` trước `<aside>`, chuyển 4 nút ở chân thanh bên (Tải về, Thùng rác, Khóa, Cài đặt) sang `onSelect`; lưới `.app` thêm cột 48 px; vùng trang web (`setTabArea`) dời theo. Sửa e2e có bấm các nút chân thanh bên.
- [ ] **Bước 3:** CSS theo `DESIGN.md` (bảng, tiêu đề dính, dòng chọn, thanh hàng loạt), khóa i18n `accounts.*` vi + en.
- [ ] **Bước 4:** `npm run lint && npm run typecheck && npm test && npm run build` xanh.
- [ ] **Bước 5:** Ghi quyết định vào `docs/quyet-dinh.md`, fragment (bump minor), `npm run release`, commit, đẩy, mở PR (không gộp).
- [ ] **Bước 6 (máy chủ dự án):** chạy app thật với 1000 tài khoản thử, cuộn mượt; sửa hàng loạt 100 tài khoản; chụp vào `docs/screenshots/ql-tai-khoan-1/`.
