---
bump: minor
---

## User

- Tải được video cần đăng nhập: bấm “Dùng cookie…”, lấy từ tài khoản trong Tabby, dán hoặc mở file
- Cookie chỉ giữ của đúng trang đó, mã hóa trên máy và xóa được bất cứ lúc nào
- Trước khi tải bằng cookie, app nhắc rằng trang có thể khóa tài khoản và nên dùng tài khoản phụ
- Thêm danh sách “Trang hỗ trợ” có ô tìm trong Tải video
- AI phải xin phép trước khi dùng cookie của mỗi trang, và biết cách xử lý khi trang đòi xác minh robot

## Developer

- Add `video-cookies.ts` and migration 26 (`video_cookies`): per-site cookies sealed by the vault, with a per-site AI permission that resets when the cookies change
- Pass cookies to yt-dlp through a temporary cookies.txt that exists only during the run, and hide their values in its error text
- Split `video-look.ts` out of `videos.ts`; cache looks per cookie set; add `cookieExpired` and `cookieMissing` errors
- Add MCP tool `list_video_sites` (74 total) and `use_cookies` on `get_video_info` and `download_video`; explain robot checks in errors and server instructions
- Add `VideoCookieControl`, `VideoCookiesDialog` and `VideoSitesDialog`
