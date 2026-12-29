# Cầu nối MCP riêng, sống qua cập nhật

Chủ dự án báo 2026-12-29: connector "tabby" trong Claude Desktop không hoạt động; duyệt cách sửa ("Làm đi"). Một PR, bản minor.

## Nguyên nhân

- Claude Desktop nối vào Tabby bằng `Tabby.exe --mcp-stdio`, chạy từ thư mục cài.
- Bộ cài cập nhật (NSIS, `allowOnlyOneInstallerInstance.nsh`) đóng mọi tiến trình có đường dẫn nằm trong thư mục cài, gồm cả cầu nối. Log 2026-12-29: tải xong 0.71.0 lúc 17:12:45, cầu nối chết 17:12:55, Tabby mở lại 17:13:05.
- Claude Desktop không tự chạy lại cầu nối đã chết, nên connector hỏng tới khi mở lại Claude Desktop.

## Cách sửa

- Cầu nối mới `native/tabby-mcp.cs` (C#, vài chục KB, biên dịch bằng `csc.exe` có sẵn trong Windows), đóng gói ở `resources/tabby-mcp.exe`.
- Mỗi lần mở, app chép nó ra `<userData>\mcp\tabby-mcp.exe`, ngoài thư mục cài, nên bộ cài không đóng. Cầu nối đang chạy thì file cũ được đổi tên (Windows cho đổi tên file đang chạy), bản mới dùng từ lần sau.
- Cầu nối tự tìm `data.db` ở thư mục cha, đọc bằng `winsqlite3.dll` của Windows, gửi thẳng tới MCP server của app. Không cần tham số.
- Tabby đang tắt: vẫn trả lời `initialize`, `tools/list` (trống), `ping`, nên connector không hỏng khi Claude Desktop mở trước. Tabby mở lên thì gửi `notifications/tools/list_changed`.
- Đang cập nhật (vừa mất Tabby trong 2 phút): lệnh chưa tới Tabby được chờ tối đa 45 giây rồi gửi lại. Lệnh đã gửi mà đứt giữa chừng thì báo lỗi, không tự gửi lại.
- `Tabby.exe --mcp-stdio` giữ nguyên cho cấu hình cũ. Phải đổi cấu hình một lần mới có lợi ích của cầu nối mới.

## Ảnh hưởng MCP

Không thêm, sửa hay bỏ tool; `MCP_INSTRUCTIONS` không đổi vì chỉ đổi đường truyền. Lệnh nối ở màn "MCP cho AI" đổi sang cầu nối mới; cập nhật `docs/huong-dan-ghi-chu-ai.md`, `docs/huong-dan-thu-gd1.md`.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, `native/tabby-mcp.cs` (đọc mã truy cập), `src/main/mcp/stdio-main.ts`, `index.ts` (trên 25 KB), `electron-builder.yml`, tài liệu |
| DeepSeek | Task 1: `src/main/bridge-install.ts`. Task 2: `scripts/build/bridge.mjs` |

## Task 1: Chép cầu nối ra ngoài thư mục cài

Sửa `src/main/bridge-install.ts` (giữ nguyên chữ ký). Làm xanh `src/main/bridge-install.test.ts`.

`installBridge(source, dir)` trả về đường dẫn file đích `join(dir, 'tabby-mcp.exe')`, hoặc `null` khi không dùng được. Không bao giờ ném lỗi. Chỉ dùng `node:fs` (hàm đồng bộ) và `node:path`.

1. `source` không tồn tại: trả `null`, không tạo gì.
2. Tạo `dir` (recursive). Xóa các file cũ tên khớp `/^tabby-mcp\..+\.(old|tmp)$/` trong `dir`; từng file xóa không được (đang chạy) thì bỏ qua.
3. Đích đã có và nội dung giống hệt `source` (so `Buffer`): trả về đích, không ghi.
4. Chép `source` sang `tabby-mcp.<nhãn>.tmp` trong `dir` (nhãn: `Date.now()` cộng `process.pid`). Đích đã có thì đổi tên nó thành `tabby-mcp.<nhãn>.old`. Rồi đổi tên `.tmp` thành đích. Bước cuối hỏng thì đổi tên `.old` về đích.
5. Sau khi thay xong, thử xóa file `.old` vừa tạo (không được thì để lần sau).
6. Có lỗi ở bất kỳ bước nào: trả về đích nếu nó còn tồn tại, không thì `null`.

## Task 2: Biên dịch cầu nối

Sửa `scripts/build/bridge.mjs` (giữ nguyên các export). Làm xanh `scripts/build/bridge.test.mjs`.

- `compileBridge(outFile)`: đồng bộ, dùng `execFileSync` chạy `cscPath()` với các tham số, theo thứ tự: `-nologo`, `-utf8output`, `-codepage:65001`, `-target:winexe`, `-platform:x64`, `-optimize+`, `-r:System.Web.Extensions.dll`, `-win32icon:<build/icon.ico>`, `-out:<outFile>`, `<native/tabby-mcp.cs>`. Mọi đường dẫn là đường dẫn tuyệt đối kiểu Windows (`resolve`), tính từ gốc repo (`import.meta.dirname` + `../..`). Tạo thư mục chứa `outFile` trước. Trả về đường dẫn tuyệt đối của `outFile`.
- `cscPath()`: `join(process.env.SystemRoot ?? 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe')`.
- Biên dịch lỗi: ném `Error` có chữ `csc failed` kèm stdout của csc (csc ghi lỗi ra stdout).
- `export default` là hook `beforePack` của electron-builder: hàm async, gọi `compileBridge(BRIDGE_OUT)`. Không chạy gì khi chỉ import file.
