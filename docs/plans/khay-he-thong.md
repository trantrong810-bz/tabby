# Thu Tabby xuống khay hệ thống, tự chạy cùng Windows

Chủ dự án yêu cầu 2026-12-27: "Thu Tabby xuống khay hệ thống, tự chạy cùng Windows", chọn 1A 2A 3A. Một PR, bản minor.

## Quyết định

- **1A**: bấm X thì thu xuống khay, tài khoản vẫn chạy và nhận tin. Lần đầu có thông báo Windows. Thoát hẳn ở menu của icon khay. Cài đặt › Chung có ô để đổi lại X là thoát hẳn.
- **2A**: tự chạy cùng Windows tắt sẵn, bật ở Cài đặt › Chung.
- **3A**: Windows tự mở Tabby thì chỉ có icon ở khay, không bật cửa sổ. Máy dùng mã PIN: có thông báo chờ nhập PIN.
- Icon khay luôn có. Bấm trái: hiện cửa sổ. Bấm phải: Mở Tabby, Khóa (khi dùng PIN và đang mở khóa), Khởi động lại để cập nhật (khi đã tải xong bản mới), Thoát.

## Cách làm

- `src/main/tray.ts`: nội dung menu, thông báo, và `BackgroundMode` (nhớ lựa chọn, quyết định X là ẩn hay thoát); không phụ thuộc Electron. `index.ts` nối `Tray`, `Notification`, `app.setLoginItemSettings`.
- Thoát thật (menu khay, cài bản cập nhật, Windows tắt máy) đi qua `before-quit` hoặc `session-end` nên không bị chặn.
- Tự chạy: khóa Run của người dùng hiện tại, kèm cờ `--startup`. Trạng thái luôn đọc từ Windows (người dùng có thể tắt trong Task Manager). Bản chạy từ mã nguồn: `null`, ô bị khóa.
- Gỡ cài đặt để lại một dòng trong khóa Run trỏ tới file không còn; Windows bỏ qua dòng này.

## Ảnh hưởng MCP

- `get_app_info` thêm `close_to_tray`, `start_with_windows`.
- Tool mới `update_app_settings` (tổng 66): đổi hai lựa chọn này khi người dùng nhờ. Không có tool thoát app: AI tự tắt app thì mất kết nối.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, `src/shared`, IPC, preload, MCP, `index.ts` (trên 25 KB), i18n, CSS, e2e, tài liệu |
| DeepSeek | Task 1: `src/main/tray.ts`. Task 2: `BackgroundSetting.tsx` |

## Task 1: Menu khay và chế độ chạy nền

Sửa `src/main/tray.ts` (đã có kiểu và khung hàm, giữ nguyên chữ ký). Làm xanh `src/main/tray.test.ts`. Chữ hiển thị đúng như trong test.

- `trayMenu(state, lang)`: `open` luôn đứng đầu; `lock` chỉ khi `canLock`; `update` chỉ khi `updateVersion` khác null, chữ có số bản; `quit` luôn cuối. Đường kẻ `separator` ngay trước nhóm `update`/`quit`, chỉ một đường.
- `trayNotice(kind, lang)`: chữ của thông báo.
- `BackgroundMode`:
  - `behavior()`: `closeToTray` là true trừ khi `read('tray.closeToTray')` là `'0'`; `startWithWindows` lấy từ `deps.loginItem.get()` mỗi lần gọi.
  - `set(patch)`: `closeToTray` ghi `'1'`/`'0'`; `startWithWindows` gọi `deps.loginItem.set(...)`, nhưng bỏ qua khi `loginItem.get()` là null. Trả về `behavior()`. Khóa không có trong patch thì không đụng tới.
  - `allowQuit()`: từ đây `keepOnClose()` luôn trả false.
  - `keepOnClose()`: gọi khi cửa sổ sắp đóng. Trả true nghĩa là ẩn cửa sổ thay vì đóng: chỉ khi chưa `allowQuit()` và đang bật thu xuống khay. Lần đầu tiên trả true (`read('tray.noticeShown')` khác `'1'`) thì ghi `'1'` rồi gọi `deps.notify('hidden')`.
- Không import Electron, không dùng `any`.

## Task 2: Hai ô trong Cài đặt › Chung

Sửa `src/renderer/src/components/BackgroundSetting.tsx`. Mẫu để theo: `src/renderer/src/components/AlertToastSetting.tsx`. Làm xanh `src/renderer/src/components/BackgroundSetting.test.tsx`.

- Lúc hiện: `window.api.getAppBehavior()`. Chưa có kết quả thì hai ô bị khóa.
- Hai ô tick, theo thứ tự: `background.closeToTray` và `background.startup`, mỗi ô có câu giải thích `background.closeToTrayHint`, `background.startupHint` nối bằng `aria-describedby`.
- Bấm: gọi `window.api.setAppBehavior({ closeToTray })` hoặc `({ startWithWindows })`, áp kết quả trả về. Lỗi: giữ giá trị cũ, hiện `background.error` trong `role="alert"`; lần bấm sau xóa lỗi.
- `startWithWindows` là null (bản chạy từ mã nguồn): ô thứ hai bị khóa, bỏ tick, câu giải thích đổi thành `background.startupUnavailable`.
- Khung ngoài là fragment gồm hai `<div className="alert-toast-setting">`, mỗi div có `<label className="check">` và `<p className="field-hint">`; lỗi là `<p className="field-error" role="alert">` ở cuối.
