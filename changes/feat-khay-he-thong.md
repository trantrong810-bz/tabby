---
bump: minor
---

## User

- Bấm X thì Tabby thu xuống khay hệ thống (góc phải thanh tác vụ), các tài khoản vẫn chạy và nhận tin nhắn. Muốn thoát hẳn, bấm chuột phải vào icon Tabby ở khay rồi chọn Thoát.
- Có thể cho Tabby tự chạy khi bật máy: bật "Tự chạy cùng Windows" ở Cài đặt › Chung. Tabby sẽ chờ ở khay, không bật cửa sổ, và tự mở các tài khoản "Luôn chạy".
- Muốn nút X tắt hẳn Tabby như trước thì bỏ tick "Bấm X thì thu xuống khay hệ thống" ở Cài đặt › Chung.

## Developer

- Add a tray icon and `BackgroundMode` (`src/main/tray.ts`): closing the window hides it unless the app is really quitting or the setting is off
- Register the app at login with `--startup`, which keeps the window hidden
- Add the `update_app_settings` MCP tool and extend `get_app_info`
