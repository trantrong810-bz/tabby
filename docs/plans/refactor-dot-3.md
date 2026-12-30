# Refactor đợt 3: chia `src/main/index.ts`

Kế hoạch tổng: `docs/plans/refactor.md`. Chủ dự án cho làm 2026-12-30 (chọn "A. Sửa 2 lỗi trước, rồi đợt 3").

**Mục tiêu:** `index.ts` (1.832 dòng) còn dưới 400 dòng, chỉ giữ thứ tự khởi tạo và thứ tự đóng app. Hành vi không đổi.

**Mẫu chung:** mỗi phần là một hàm nhận `deps` và trả đối tượng, có test với phụ thuộc giả. File mới tối đa 600 dòng, không import `index.ts`, không vòng import. Dời code thì giữ nguyên chú thích.

## PR 3a: `refactor/index-leaves`

| Task | File mới | Ai làm |
| --- | --- | --- |
| 1 | `src/main/file-dialogs.ts` | Sonnet |
| 2 | `src/main/toasts.ts`, `src/main/tray-setup.ts` | Sonnet |
| 3 | `src/main/updates-setup.ts`, `src/main/e2e-env.ts` | Haiku |
| 4 | `src/main/app-window.ts` (thay tên `shell.ts` vì `shell` là của Electron), nối vào `index.ts` | Phiên chính |

## Task 1: hộp mở, lưu file

Tạo `src/main/file-dialogs.ts` và `src/main/file-dialogs.test.ts`. Hiện `index.ts` lặp cùng một kiểu 3 lần mở, 5 lần lưu (tìm `showOpenDialog`, `showSaveDialog`).

```ts
export interface FileDialogsDeps {
  open(options: OpenDialogOptions): Promise<OpenDialogReturnValue>
  save(options: SaveDialogOptions): Promise<SaveDialogReturnValue>
  documents(): string // thư mục Tài liệu
}
export interface FileDialogs {
  /** null nếu hủy. Quá cỡ: ValidationError('file', `must be at most ${maxMB} MB`), chưa đọc file. */
  readText(filter: FileFilter, maxMB: number): Promise<string | null>
  /** `content` chỉ chạy sau khi người dùng chọn chỗ lưu. Trả đường dẫn, null nếu hủy. */
  saveText(name: string, filter: FileFilter, content: () => string | Promise<string>, options?: { private?: boolean }): Promise<string | null>
}
export function createFileDialogs(deps: FileDialogsDeps): FileDialogs
```

Hộp mở: `properties: ['openFile'], filters: [filter]`. Hộp lưu: `defaultPath: join(documents(), name), filters: [filter]`. `private` ghi file với `mode: 0o600`. Đọc, ghi UTF-8 bằng `node:fs/promises`. Test dùng thư mục tạm thật: đọc được, hủy, quá cỡ, lưu, hủy thì `content` không chạy, `private` ra quyền 600 (bỏ qua trên Windows).

## Task 2: thông báo Windows và khay

Tạo `src/main/toasts.ts`, `src/main/tray-setup.ts` và test của từng file. Dời từ `index.ts`: `shownToasts`, `notifyTray`, `loginItem`, `background`, `app.on('before-quit')`, `win.on('session-end')`, `trayActions`, `tray`, và hằng `STARTUP_FLAG`.

```ts
// toasts.ts
export interface Toasts { show(content: { title: string; body: string }, onClick: () => void): void }
/** Giữ thông báo đang hiện trong bộ nhớ; không hiện khi đang thoát hoặc Windows không hỗ trợ. */
export function createToasts(quitting: () => boolean): Toasts

// tray-setup.ts
export const STARTUP_FLAG = '--startup'
export interface TraySetupDeps {
  win: BrowserWindow
  icon: string // đường dẫn ảnh
  settings: { get(key: string): string | null; set(key: string, value: string): void }
  startup: Startup
  toasts: Toasts
  language(): 'vi' | 'en'
  showWindow(): void
  canLock(): boolean
  lock(): void
  updates: { state(): UpdateState; install(): void }
}
export interface TraySetup { background: BackgroundMode; notify(kind: TrayNotice): void }
export function setupTray(deps: TraySetupDeps): TraySetup
```

## Task 3: cập nhật và biến e2e

Tạo `src/main/updates-setup.ts` (dời nguyên hàm `setupUpdates` ở cuối `index.ts`, tham số đổi thành `publish: (state: UpdateState) => void`, kèm hai hằng `UPDATE_…`) và `src/main/e2e-env.ts`:

```ts
/** Biến môi trường chỉ có tác dụng khi chạy từ mã nguồn (e2e). */
export interface E2eEnv { text(name: string): string | undefined; number(name: string): number | undefined }
export function createE2eEnv(packaged: boolean, env: NodeJS.ProcessEnv): E2eEnv
```

`text`: chuỗi rỗng là undefined. `number`: chỉ số hữu hạn lớn hơn 0. Đóng gói rồi thì luôn undefined.

## Ảnh hưởng MCP

Không tool nào đổi: chỉ dời code của `index.ts`.
